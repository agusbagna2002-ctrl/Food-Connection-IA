import Link from "next/link";
import { notFound } from "next/navigation";
import { pausar } from "@/app/acciones";
import { CamposContacto } from "@/componentes/campos-contacto";
import { BorrarContacto, Campo, Formulario } from "@/componentes/formularios";
import { dia, diaYHora, ORIGENES, pesos } from "@/componentes/formato";
import { historial } from "@/src/base";
import { ETIQUETAS, type Categoria } from "@/src/derivacion";
import { consultasDe, ESTADOS, verFicha } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ existia?: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const { existia } = await searchParams;
  const c = /^\d{1,18}$/.test(id) ? await verFicha(base(), id) : undefined;
  if (!c) notFound();
  const [consultas, charla] = await Promise.all([consultasDe(base(), id), historial(base(), id)]);
  return (
    <>
      <div className="titulo">
        <div><h1>{c.nombre ?? c.nombre_whatsapp ?? "Sin nombre"}</h1><p className="tenue">{ORIGENES[c.origen]}, desde el {dia(c.creado)}</p></div>
        {c.telefono && <div className="filtros"><a href={`https://wa.me/${c.telefono}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a></div>}
      </div>
      {existia && <p className="aviso ok">Este cliente ya estaba cargado. Completamos lo que le faltaba.</p>}
      <div className="dos-columnas">
        <div>
          <section className="caja">
            <h2>Pedidos y consultas</h2>
            {consultas.length ? (
              <ul className="lista">{consultas.map((q) => (
                <li key={q.id}><Link href={`/consultas/${q.id}`}>{ETIQUETAS[q.categoria as Categoria] ?? q.categoria}</Link> <span className="tenue">{dia(q.creado)} · {ESTADOS[q.estado]}{q.total != null && ` · ${pesos(q.total)}`}</span></li>
              ))}</ul>
            ) : <p className="tenue">Todavía no tiene.</p>}
            <details>
              <summary>Cargar pedido o consulta</summary>
              <Formulario accion="nuevaConsulta" boton="Cargar">
                <input type="hidden" name="contacto" value={c.id} />
                <label>Tipo<select name="categoria" defaultValue="pedido">{Object.entries(ETIQUETAS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
                <label>Qué necesita<textarea name="resumen" rows={3} required /></label>
                <div className="fila">
                  <Campo etiqueta="Fecha" name="fecha_evento" type="date" />
                  <Campo etiqueta="Personas" name="personas" inputMode="numeric" />
                  <Campo etiqueta="Total ($)" name="total" inputMode="numeric" />
                </div>
              </Formulario>
            </details>
          </section>
          <section className="caja">
            <h2>Charla con la IA</h2>
            <form action={pausar} className="pausa">
              <input type="hidden" name="id" value={c.id} /><input type="hidden" name="pausar" value={c.pausado ? "no" : "si"} />
              <span className="tenue">{c.pausado ? "La IA está en pausa con este cliente." : "La IA le contesta a este cliente."}</span>
              <button className="secundario">{c.pausado ? "Reactivar" : "Pausar"}</button>
            </form>
            <div className="charla">{charla.map((m, i) => <p key={i} className={m.rol}>{m.texto}<small>{diaYHora(m.creado)}</small></p>)}</div>
            {!charla.length && <p className="tenue">Sin mensajes en los últimos 14 días.</p>}
          </section>
        </div>
        <section className="caja">
          <h2>Datos</h2>
          <Formulario accion="editarContacto" boton="Guardar"><input type="hidden" name="id" value={c.id} /><CamposContacto c={c} /></Formulario>
          <BorrarContacto id={c.id} />
        </section>
      </div>
    </>
  );
}
