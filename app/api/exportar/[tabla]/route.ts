import type { Objeto } from "@/src/cambios";
import { aCsv } from "@/src/contactos";
import { paraDescargar, propiedadesDe } from "@/src/propiedades-base";
import { base } from "@/src/servicios";
import { exigirPermiso } from "@/src/sesion";

// Para respaldos y para fusionar con la app actual más adelante. Al final van las propiedades que creó el equipo.
const TABLAS: Record<string, [Objeto, string]> = {
  contactos: ["cliente", "select id, id_externo, coalesce(nombre, nombre_whatsapp) as nombre, apellido, dni, tipo, telefono, email, empresa, cuit, notas, fuente, origen, creado, propiedades from contactos order by id"],
  pedidos: ["pedido", `select q.id, q.contacto_id, coalesce(nullif(concat_ws(' ', c.nombre, c.apellido), ''), c.nombre_whatsapp) as contacto, c.telefono, coalesce(q.tipo, c.tipo) as tipo, q.categoria, q.responsable, q.estado, q.resumen,
    q.fecha_evento::text as fecha_evento, q.personas, q.medio_pago, q.detalle::text as detalle, q.total, q.entrega, q.horario, q.direccion, q.costo_envio, q.origen, q.confirmado_por, q.confirmado_en, q.creado, q.propiedades
    from consultas q join contactos c on c.id = q.contacto_id order by q.id`],
  productos: ["producto", "select id, rubro, nombre, incluye, personas, unidad, lote, efectivo, transferencia, hasta::text as hasta, activo, propiedades from productos order by orden, nombre"],
};

export async function GET(_: Request, { params }: { params: Promise<{ tabla: string }> }) {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return new Response(usuario.error, { status: 403 });
  const { tabla } = await params;
  const elegida = Object.hasOwn(TABLAS, tabla) ? TABLAS[tabla] : undefined;
  if (!elegida) return new Response("No existe", { status: 404 });
  const [objeto, sql] = elegida;
  const [propiedades, { rows }] = await Promise.all([propiedadesDe(base(), objeto), base().query(sql)]);
  return new Response(aCsv(paraDescargar(propiedades, rows)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${tabla}.csv"`, "Cache-Control": "no-store" },
  });
}
