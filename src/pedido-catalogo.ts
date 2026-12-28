import { z } from "zod";
import { avisarEquipo, type Servicios } from "./atender";
import { crearConsulta } from "./base";
import { leerCatalogo } from "./catalogo";
import { guardarContacto } from "./contactos";
import { cotizar } from "./cotizador";
import { claveValida } from "./formulario";
import { normalizarTelefono } from "./telefono";

const texto = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || undefined);
const Item = z.object({
  name: z.string().trim().min(1).max(200),
  qty: z.coerce.number().int().positive().max(10_000),
  catalog_id: texto(100),
  itemType: texto(40),
  pax: z.coerce.number().int().nonnegative().max(100_000).nullish(),
  flavors: z.array(z.string().max(100)).max(50).nullish(),
});
// Los mismos nombres que el formulario del catálogo ya manda a su función createOrder.
const PedidoCatalogo = z.object({
  client_name: z.string().trim().min(1).max(120),
  client_phone: z.string().trim().min(1).max(40),
  client_email: texto(200),
  event_date: texto(40),
  delivery_type: z.enum(["retiro", "envio"]),
  delivery_address: texto(300),
  delivery_schedule: texto(60),
  delivery_cost: z.coerce.number().nonnegative().max(10_000_000).nullish(),
  notes: texto(2000),
  cash_on_delivery: z.boolean().nullish(),
  items_detail: z.record(z.string(), Item).refine((i) => Object.keys(i).length > 0, "Falta elegir productos"),
});

/** Entrada para el catálogo, de servidor a servidor, con la misma clave que el formulario. */
export async function recibirPedidoCatalogo(
  pedido: Request, clave: string, s: Pick<Servicios, "db"> & { avisos?: Pick<Servicios, "negocio" | "whatsapp"> },
): Promise<Response> {
  if (!claveValida(pedido, clave)) return Response.json({ error: "Clave inválida" }, { status: 401 });
  const r = PedidoCatalogo.safeParse(await pedido.json().catch(() => undefined));
  if (!r.success) {
    return Response.json({ error: "Datos inválidos", campos: r.error.issues.map((i) => i.path.join(".")) }, { status: 400 });
  }
  const d = r.data;
  const items = Object.entries(d.items_detail).map(([id, i]) => ({ ...i, id: i.catalog_id ?? id }));
  const servicios = items.filter((i) => i.itemType === "service");
  const medio = d.cash_on_delivery ? "efectivo" : "transferencia";

  // Los servicios se cobran por persona: ese total lo completa alguien del equipo.
  const cuenta = servicios.length ? undefined : cotizar(await leerCatalogo(s.db), items.map((i) => ({ id: i.id, cantidad: i.qty })), medio);
  const telefono = normalizarTelefono(d.client_phone);
  const email = z.email().safeParse(d.client_email).data;
  const fecha = z.iso.date().safeParse(d.event_date).data;
  const personas = Math.max(0, ...servicios.map((i) => i.pax ?? 0)) || null;

  // Un dato raro no frena el pedido: queda escrito para que lo vea una persona.
  const resumen = [
    items.map((i) => `${i.itemType === "service" ? i.name : `${i.qty} x ${i.name}`}${i.flavors?.length ? ` (${i.flavors.join(", ")})` : ""}`).join(", "),
    `Paga en ${medio}`,
    !telefono && `Teléfono para revisar: ${d.client_phone}`,
    d.client_email && !email && `Mail para revisar: ${d.client_email}`,
    d.event_date && !fecha && `Fecha para revisar: ${d.event_date}`,
    d.notes && `Comentarios: ${d.notes}`,
  ].filter(Boolean).join("\n");

  const contacto = await guardarContacto(s.db, { nombre: d.client_name, telefono, email }, "formulario");
  const consulta = await crearConsulta(s.db, {
    contacto: contacto.id, categoria: "pedido", responsable: "luca", resumen, origen: "formulario", aparte: true,
    fecha_evento: fecha, personas, entrega: d.delivery_type, horario: d.delivery_schedule, direccion: d.delivery_address,
    costo_envio: d.delivery_type === "envio" && d.delivery_cost ? Math.round(d.delivery_cost) : null,
    pedido: cuenta?.ok ? { medio_pago: medio, detalle: cuenta.lineas, total: cuenta.total } : undefined,
  });
  if (s.avisos) await avisarEquipo({ db: s.db, ...s.avisos }, consulta, "pedido", { nombre: d.client_name, telefono: telefono ?? null }, resumen);
  return Response.json({ ok: true, id: consulta });
}
