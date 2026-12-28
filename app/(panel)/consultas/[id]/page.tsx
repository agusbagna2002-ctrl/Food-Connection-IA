import Link from "next/link";
import { notFound } from "next/navigation";
import { moverConsulta } from "@/app/acciones";
import { Campo, Formulario, MoverEstado } from "@/componentes/formularios";
import { dia, diaYHora, entregaLegible, ORIGENES, pesos, telefonoLegible } from "@/componentes/formato";
import { ETIQUETAS, NOMBRES } from "@/src/derivacion";
import { ESTADOS, verConsulta } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Consulta({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const c = /^\d{1,18}$/.test(id) ? await verConsulta(base(), id) : undefined;
  if (!c) notFound();
  const abierta = ["nueva", "presupuestada", "esperando_pago"].includes(c.estado);
  return (
    <>
      <div className="titulo">
        <div><h1>{c.contacto}</h1><p className="tenue">{ORIGENES[c.origen]}, {diaYHora(c.creado)}</p></div>
        <div className="filtros">
          <Link href={`/contactos/${c.contacto_id}`}>Ver ficha</Link>
          {c.telefono && <a href={`https://wa.me/${c.telefono}`} target="_blank" rel="noreferrer">WhatsApp {telefonoLegible(c.telefono)}</a>}
        </div>
      </div>
      <div className="dos-columnas">
        <div>
          <section className="caja">
            <h2>Pedido</h2>
            {c.detalle ? (
              <table>
                <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
                <tbody>{c.detalle.map((l) => <tr key={l.id}><td>{l.nombre}</td><td>{l.cantidad}</td><td>{pesos(l.precio)}</td><td>{pesos(l.subtotal)}</td></tr>)}</tbody>
              </table>
            ) : <p className="tenue">Sin productos cotizados.</p>}
            <p className="total">Total <b>{pesos(c.total)}</b>{c.medio_pago && ` en ${c.medio_pago}`}{c.costo_envio ? `, más ${pesos(c.costo_envio)} de envío` : ""}</p>
            {entregaLegible(c) && <p>{entregaLegible(c)}{c.fecha_evento && ` · ${dia(c.fecha_evento)}`}</p>}
            {c.email && <p><a href={`mailto:${c.email}`}>{c.email}</a></p>}
          </section>
          <section className="caja">
            <h2>Estado</h2>
            <MoverEstado id={c.id} estado={c.estado} opciones={ESTADOS} />
            {abierta && (
              <form action={moverConsulta} className="confirmar">
                <input type="hidden" name="id" value={c.id} /><input type="hidden" name="estado" value="confirmada" />
                <p>Confirmalo solo cuando hayas visto el pago acreditado en la cuenta. Un comprobante no alcanza.</p>
                <button>El pago entró, confirmar pedido</button>
              </form>
            )}
            {c.confirmado_en && <p className="tenue">Confirmado por {c.confirmado_por}, {diaYHora(c.confirmado_en)}</p>}
          </section>
        </div>
        <section className="caja">
          <h2>Datos</h2>
          <Formulario accion="editarConsulta" boton="Guardar">
            <input type="hidden" name="id" value={c.id} />
            <label>Qué necesita<textarea name="resumen" rows={6} defaultValue={c.resumen} /></label>
            <div className="fila">
              <label>Tipo<select name="categoria" defaultValue={c.categoria}>{Object.entries(ETIQUETAS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
              <label>Responsable<select name="responsable" defaultValue={c.responsable}>{Object.entries(NOMBRES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
            </div>
            <div className="fila">
              <Campo etiqueta="Fecha" name="fecha_evento" type="date" defaultValue={c.fecha_evento ?? ""} />
              <Campo etiqueta="Personas" name="personas" inputMode="numeric" defaultValue={c.personas ?? ""} />
            </div>
            <div className="fila">
              <label>Entrega<select name="entrega" defaultValue={c.entrega ?? ""}><option value="">Sin definir</option><option value="retiro">Retiro en San Telmo</option><option value="envio">Envío a domicilio</option></select></label>
              <Campo etiqueta="Horario" name="horario" maxLength={60} defaultValue={c.horario ?? ""} />
            </div>
            <Campo etiqueta="Dirección de envío" name="direccion" maxLength={300} defaultValue={c.direccion ?? ""} />
            <div className="fila">
              <Campo etiqueta="Costo de envío ($)" name="costo_envio" inputMode="numeric" defaultValue={c.costo_envio ?? ""} />
              <Campo etiqueta="Total sin envío ($)" name="total" inputMode="numeric" defaultValue={c.total ?? ""} />
            </div>
          </Formulario>
        </section>
      </div>
    </>
  );
}
