import { legible } from "@/componentes/formato";
import { Evolucion, FiltrosTablero, Numero, type Resumen } from "@/componentes/tableros";
import { hoyEnArgentina } from "@/src/catalogo";
import { leerDireccion, type Busqueda } from "@/src/direccion";
import { ESTADOS } from "@/src/estados";
import { leerPeriodo, tramo, type Cifra, type Periodo } from "@/src/metricas";
import { leerVentas } from "@/src/metricas-base";
import { puede } from "@/src/permisos";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

const corta = ({ clave, nombre, valor, formato }: Cifra): Resumen => ({ clave, nombre, valor, formato });
const fechas = (p: Periodo) => (p.desde === p.hasta ? `El ${tramo(p)}` : `Del ${tramo(p)}`);
const cuantos = (n: number) => `${n} ${n === 1 ? "pedido" : "pedidos"}`;

function Tarjeta({ c, antes }: { c: Cifra; antes: Cifra }) {
  const cambio = antes.valor && c.valor !== null ? Math.round((c.valor / antes.valor - 1) * 100) : undefined;
  return (
    <div>
      <dt>{c.nombre}</dt>
      <dd><Numero de={corta(c)} /></dd>
      <dd className="antes">{cambio !== undefined && <b>{cambio > 0 ? "▲ +" : cambio < 0 ? "▼ " : ""}{cambio}%</b>} Antes: <Numero de={corta(antes)} /></dd>
      <dd className="explica">{c.explica}</dd>
    </div>
  );
}

function Barras({ titulo, explica, filas }: { titulo: string; explica: string; filas: { c: Cifra; extra: string }[] }) {
  const mayor = Math.max(...filas.map((f) => f.c.valor ?? 0), 1);
  return (
    <section>
      <h2>{titulo}</h2>
      <p className="explica">{explica}</p>
      <ul className="barras">{filas.map(({ c, extra }) => (
        <li key={c.clave}><Numero de={corta(c)}>
          <span>{c.nombre}</span><small>{extra}</small><b>{legible(c.valor, c.formato)}</b>
          <i aria-hidden="true"><i style={{ width: `${((c.valor ?? 0) / mayor) * 100}%` }} /></i>
        </Numero></li>
      ))}</ul>
    </section>
  );
}

export default async function PaginaVentas({ searchParams }: { searchParams: Busqueda }) {
  const usuario = await exigirUsuario();
  const q = await leerDireccion(searchParams);
  const v = await leerVentas(base(), q);
  const { entraron, confirmados } = v.conversion;
  return (
    <div className="pantalla">
      <div className="titulo">
        <div><h1>Ventas</h1><p className="tenue">{fechas(v.periodo)}. Se compara con la misma cantidad de días de antes: {tramo(v.anterior)}. Tocá un número para ver sus pedidos.</p></div>
        {puede(usuario.rol, "cargar") && <div className="botones"><a className="boton secundario" href="/api/exportar/pedidos">Descargar pedidos</a></div>}
      </div>
      <FiltrosTablero periodo={leerPeriodo(q, hoyEnArgentina())} />
      <dl className="numeros">
        {(["vendido", "pedidos", "ticket", "envio"] as const).map((m) => <Tarjeta key={m} c={v.actual[m]} antes={v.antes[m]} />)}
        <div>
          <dt>Conversión</dt>
          <dd><Numero de={corta(confirmados)}>{entraron.valor ? `${Math.round((confirmados.valor! / entraron.valor) * 100)}%` : "Sin datos"}</Numero></dd>
          <dd className="antes"><Numero de={corta(confirmados)} /> de <Numero de={corta(entraron)} /></dd>
          <dd className="explica">De los pedidos creados en esos días, cuántos hoy están confirmados o entregados. No cuenta reclamos, alergias ni comprobantes.</dd>
        </div>
      </dl>
      {(v.sinTotal.lista.length > 0 || v.diferencias.lista.length > 0) && (
        <ul className="avisos">
          {v.diferencias.lista.length > 0 && <li><Numero de={corta(v.diferencias)}>{cuantos(v.diferencias.lista.length)}</Numero> con un total que no coincide con sus productos. Diferencia: <b>{legible(v.diferencias.valor, "pesos")}</b>.</li>}
          {v.sinTotal.lista.length > 0 && <li><Numero de={corta(v.sinTotal)}>{cuantos(v.sinTotal.lista.length)}</Numero> sin total cargado: no {v.sinTotal.lista.length === 1 ? "suma" : "suman"} en lo vendido.</li>}
        </ul>
      )}
      {v.actual.pedidos.lista.length ? (
        <>
          <section className="bloque">
            <h2>Evolución de lo vendido</h2>
            <p className="explica">Según el día en que se confirmó el pago.</p>
            <Evolucion columnas={v.evolucion.map((c) => ({ ...corta(c), eje: c.eje, pedidos: c.lista.length }))} />
          </section>
          <div className="metricas">
            {v.grupos.map((g) => <Barras key={g.titulo} titulo={g.titulo} explica={g.explica} filas={g.cifras.map((c) => ({ c, extra: cuantos(c.lista.length) }))} />)}
            <Barras titulo={v.productos.titulo} explica={v.productos.explica} filas={v.productos.cifras.map((c) => ({ c, extra: `${c.unidades.toLocaleString("es-AR")} u.` }))} />
          </div>
        </>
      ) : <p className="nada">No hay pedidos confirmados en estos días.</p>}
      <section className="bloque">
        <h2>Embudo y tiempo por etapa</h2>
        <p className="explica">De los pedidos creados en esos días, cuántos llegaron a cada etapa y cuánto estuvieron en ella, en promedio. Los perdidos cuentan hasta donde llegaron. El tiempo es solo de los que ya salieron de la etapa.</p>
        <table className="embudo">
          <thead><tr><th>Etapa</th><th className="cifra">Llegaron</th><th className="cifra">Del total</th><th className="ancha" /><th className="cifra">Tiempo promedio</th></tr></thead>
          <tbody>{v.embudo.map(({ etapa, llegaron, tiempo }) => {
            const parte = entraron.valor ? (llegaron.valor! / entraron.valor) * 100 : 0;
            return (
              <tr key={etapa}>
                <td>{ESTADOS[etapa]}</td><td className="cifra"><Numero de={corta(llegaron)} /></td><td className="cifra">{Math.round(parte)}%</td>
                <td aria-hidden="true"><div className="barra-mes" style={{ width: `${parte}%` }} /></td>
                <td className="cifra">{tiempo ? <Numero de={corta(tiempo)} /> : ""}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </section>
    </div>
  );
}
