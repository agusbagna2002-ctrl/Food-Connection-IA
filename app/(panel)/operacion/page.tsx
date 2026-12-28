import { AbrirPedido, ElegirDias, FiltrosTablero, Numero, type Resumen } from "@/componentes/tableros";
import { leerDireccion, type Busqueda } from "@/src/direccion";
import { leerTramo, SIN_DEFINIR, TRAMOS, type Cifra } from "@/src/metricas";
import { leerOperacion } from "@/src/metricas-base";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

const corta = ({ clave, nombre, valor, formato }: Cifra): Resumen => ({ clave, nombre, valor, formato });
const diaLegible = (d: string) => {
  const t = new Date(`${d}T12:00:00Z`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return t[0]!.toUpperCase() + t.slice(1);
};

export default async function PaginaOperacion({ searchParams }: { searchParams: Busqueda }) {
  await exigirUsuario();
  const q = await leerDireccion(searchParams);
  const dias = leerTramo(q);
  const o = await leerOperacion(base(), q);
  const hayAlertas = o.alertas.some((a) => a.valor);
  return (
    <div className="pantalla">
      <div className="titulo"><div><h1>Operación</h1><p className="tenue">Lo que hay que preparar y entregar, según la fecha de cada pedido. Tocá un número para ver sus pedidos.</p></div></div>
      <FiltrosTablero />
      <section className="bloque" aria-label="Alertas">
        <h2>Para revisar</h2>
        {hayAlertas ? (
          <ul className="alertas">{o.alertas.map((a) => (
            <li key={a.clave} className={a.valor ? "hay" : undefined}>
              <Numero de={corta(a)}><b>{a.valor}</b><span>{a.nombre}</span></Numero>
              <p className="explica">{a.explica}</p>
            </li>
          ))}</ul>
        ) : <p className="explica">Todo en orden: no hay fechas vencidas, pedidos sin confirmar a menos de 72 horas ni confirmados con datos sin cargar.</p>}
      </section>
      <section className="bloque">
        <h2>Entregas</h2>
        <p className="explica">Pedidos confirmados o ya entregados. Los próximos 7 días incluyen hoy.</p>
        <dl className="numeros">{o.entregas.map((e) => (
          <div key={e.tramo}>
            <dt>{TRAMOS[e.tramo]}</dt>
            <dd><Numero de={corta(e.total)} /></dd>
            <dd className="antes">{e.formas.map((f) => <span key={f.clave}>{f.nombre.split(",")[0]}: <Numero de={corta(f)} /></span>)}</dd>
          </div>
        ))}</dl>
      </section>
      <ElegirDias dias={dias} />
      <div className="operacion">
        <section>
          <h2>Entregas por horario</h2>
          {!o.agenda.length && <p className="nada">No hay entregas confirmadas para estos días.</p>}
          {o.agenda.map((d) => (
            <div key={d.dia} className="jornada">
              <h3>{diaLegible(d.dia)}</h3>
              <div className="formas">{d.formas.map((f) => (
                <div key={f.forma}>
                  <h4>{f.forma === SIN_DEFINIR ? "Sin retiro ni envío definido" : f.nombre} <span>{f.pedidos.length}</span></h4>
                  {f.pedidos.map((p) => (
                    <AbrirPedido key={p.id} id={p.id}>
                      <b>{p.clara ? p.horario : "Sin horario claro"}</b>
                      <span>
                        <strong>{p.contacto}</strong>{p.estado === "entregada" && <em className="chip">Entregado</em>}
                        <small>{p.detalle?.length ? p.detalle.map((l) => `${l.cantidad} x ${l.nombre}`).join(", ") : p.resumen}</small>
                        {!p.clara && p.horario && <small>Dice: {p.horario}</small>}
                        {f.forma === "envio" && <small className={p.direccion ? undefined : "falta"}>{p.direccion ?? "Falta la dirección"}</small>}
                      </span>
                    </AbrirPedido>
                  ))}
                  {!f.pedidos.length && <p className="explica">Ninguno.</p>}
                </div>
              ))}</div>
            </div>
          ))}
        </section>
        <section>
          <h2>A preparar</h2>
          <p className="explica">Unidades por producto, {TRAMOS[dias].toLowerCase()}. Solo pedidos confirmados que todavía no se entregaron. Los gustos y aclaraciones están en cada pedido.</p>
          {o.sinProductos.valor! > 0 && (
            <ul className="avisos"><li><Numero de={corta(o.sinProductos)}>{o.sinProductos.valor} {o.sinProductos.valor === 1 ? "pedido confirmado" : "pedidos confirmados"}</Numero> sin productos cargados: hay que {o.sinProductos.valor === 1 ? "abrirlo" : "abrirlos"} para ver qué {o.sinProductos.valor === 1 ? "lleva" : "llevan"}.</li></ul>
          )}
          {o.preparar.length > 0 && (
            <table><thead><tr><th>Producto</th><th className="cifra">Unidades</th></tr></thead>
              <tbody>{o.preparar.map((c) => <tr key={c.clave}><td>{c.nombre}</td><td className="cifra"><Numero de={corta(c)} /></td></tr>)}</tbody></table>
          )}
          {!o.preparar.length && !o.sinProductos.valor && <p className="nada">Nada para preparar en estos días.</p>}
        </section>
      </div>
    </div>
  );
}
