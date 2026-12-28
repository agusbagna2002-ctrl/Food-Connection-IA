import { aCsv } from "@/src/contactos";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

// Para respaldos y para fusionar con la app actual más adelante.
const TABLAS: Record<string, string> = {
  contactos: "select id, id_externo, coalesce(nombre, nombre_whatsapp) as nombre, apellido, dni, tipo, telefono, email, empresa, cuit, notas, fuente, origen, creado from contactos order by id",
  pedidos: `select q.id, q.contacto_id, coalesce(nullif(concat_ws(' ', c.nombre, c.apellido), ''), c.nombre_whatsapp) as contacto, c.telefono, coalesce(q.tipo, c.tipo) as tipo, q.categoria, q.responsable, q.estado, q.resumen,
    q.fecha_evento::text as fecha_evento, q.personas, q.medio_pago, q.detalle::text as detalle, q.total, q.entrega, q.horario, q.direccion, q.costo_envio, q.origen, q.confirmado_por, q.confirmado_en, q.creado
    from consultas q join contactos c on c.id = q.contacto_id order by q.id`,
  productos: "select id, rubro, nombre, incluye, personas, unidad, lote, efectivo, transferencia, hasta::text as hasta, activo from productos order by orden, nombre",
};

export async function GET(_: Request, { params }: { params: Promise<{ tabla: string }> }) {
  await exigirUsuario();
  const { tabla } = await params;
  const sql = Object.hasOwn(TABLAS, tabla) ? TABLAS[tabla] : undefined;
  if (!sql) return new Response("No existe", { status: 404 });
  return new Response(aCsv((await base().query(sql)).rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${tabla}.csv"`, "Cache-Control": "no-store" },
  });
}
