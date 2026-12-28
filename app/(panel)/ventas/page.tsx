import { ORIGENES, pesos, TIPOS } from "@/componentes/formato";
import { hoyEnArgentina } from "@/src/catalogo";
import { ETIQUETAS } from "@/src/derivacion";
import { conversion, masVendidos, ventasPor, ventasPorMes, type Grupo } from "@/src/panel";
import { puede } from "@/src/permisos";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

const mesLegible = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });

function TablaGrupo({ titulo, columna, grupos, nombres }: { titulo: string; columna: string; grupos: Grupo[]; nombres: Record<string, string> }) {
  return (
    <section className="tabla">
      <h2>{titulo}</h2>
      <table><thead><tr><th>{columna}</th><th className="cifra">Pedidos</th><th className="cifra">Vendido</th></tr></thead>
        <tbody>{grupos.map((g) => <tr key={g.clave}><td>{nombres[g.clave] ?? g.clave}</td><td className="cifra">{g.pedidos}</td><td className="cifra">{pesos(g.vendido)}</td></tr>)}</tbody></table>
    </section>
  );
}

export default async function PaginaVentas() {
  const usuario = await exigirUsuario();
  const db = base();
  const [meses, productos, tipos, origenes, quienes, c] = await Promise.all([
    ventasPorMes(db), masVendidos(db), ventasPor(db, "categoria"), ventasPor(db, "origen"), ventasPor(db, "tipo"), conversion(db),
  ]);
  const mes = hoyEnArgentina().slice(0, 7);
  const actual = meses.find((m) => m.mes === mes) ?? { mes, pedidos: 0, vendido: 0 };
  const mayor = Math.max(...meses.map((m) => m.vendido), 1);
  return (
    <div className="pantalla">
      <div className="titulo"><div><h1>Ventas</h1><p className="tenue">Solo pedidos confirmados por una persona y con total cargado.</p></div>{puede(usuario.rol, "cargar") && <div className="botones"><a className="boton secundario" href="/api/exportar/pedidos">Descargar pedidos</a></div>}</div>
      <dl className="numeros">
        <div><dt>Vendido este mes</dt><dd>{pesos(actual.vendido)}</dd></div>
        <div><dt>Pedidos confirmados este mes</dt><dd>{actual.pedidos}</dd></div>
        <div><dt>Promedio por pedido</dt><dd>{actual.pedidos ? pesos(Math.round(actual.vendido / actual.pedidos)) : "Sin datos"}</dd></div>
        <div><dt>Consultas que terminaron en venta, 30 días</dt><dd>{c.entraron ? `${c.confirmadas} de ${c.entraron}` : "Sin datos"}</dd></div>
      </dl>
      {meses.length ? (
        <div className="metricas">
          <section className="tabla">
            <h2>Por mes</h2>
            <table><thead><tr><th>Mes</th><th className="cifra">Pedidos</th><th className="cifra">Vendido</th><th className="ancha"></th></tr></thead>
              <tbody>{meses.map((m) => (
                <tr key={m.mes}><td>{mesLegible(m.mes)}</td><td className="cifra">{m.pedidos}</td><td className="cifra">{pesos(m.vendido)}</td>
                  <td aria-hidden="true"><div className="barra-mes" style={{ width: `${(m.vendido / mayor) * 100}%` }} /></td></tr>
              ))}</tbody></table>
          </section>
          <section className="tabla">
            <h2>Lo más vendido en 12 meses</h2>
            {productos.length ? (
              <table><thead><tr><th>Producto</th><th className="cifra">Cant.</th><th className="cifra">Vendido</th></tr></thead>
                <tbody>{productos.map((p) => <tr key={p.nombre}><td>{p.nombre}</td><td className="cifra">{p.cantidad}</td><td className="cifra">{pesos(p.vendido)}</td></tr>)}</tbody></table>
            ) : <p className="vacio">Aparece cuando haya pedidos con productos cotizados.</p>}
          </section>
          <TablaGrupo titulo="Por tipo de pedido, 12 meses" columna="Tipo" grupos={tipos} nombres={ETIQUETAS} />
          <TablaGrupo titulo="Por dónde entraron, 12 meses" columna="Entrada" grupos={origenes} nombres={ORIGENES} />
          <TablaGrupo titulo="Particulares y empresas, 12 meses" columna="Cliente" grupos={quienes} nombres={{ ...TIPOS, sin_definir: "Sin definir" }} />
        </div>
      ) : <p className="nada">Las métricas aparecen cuando se confirme el primer pedido.</p>}
    </div>
  );
}
