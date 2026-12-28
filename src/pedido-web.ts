import { z } from "zod";
import { avisarEquipo, type Servicios } from "./atender";
import { crearConsulta } from "./base";
import { leerCatalogo } from "./catalogo";
import { guardarContacto } from "./contactos";
import { cotizar } from "./cotizador";
import { destino } from "./derivacion";
import { claveValida } from "./formulario";
import { normalizarTelefono } from "./telefono";

const PedidoWeb = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: z.string().max(40),
  email: z.union([z.literal(""), z.email().max(200)]).default(""),
  fecha: z.union([z.literal(""), z.iso.date()]).default(""),
  entrega: z.enum(["retiro", "envio"]),
  comentarios: z.string().trim().max(1000).default(""),
  medio_pago: z.enum(["efectivo", "transferencia"]),
  items: z.array(z.object({ id: z.string().max(100), cantidad: z.number().int().positive().max(10_000) })).min(1).max(50),
});
export type ResultadoWeb = { ok: true; total: number | null } | { ok: false; error: string };

/** Entrada para el catálogo web, de servidor a servidor, con la misma clave que el formulario. */
export async function recibirPedidoExterno(pedido: Request, clave: string, s: Parameters<typeof recibirPedidoWeb>[1]): Promise<Response> {
  if (!claveValida(pedido, clave)) return Response.json({ ok: false, error: "Clave inválida" }, { status: 401 });
  const r = await recibirPedidoWeb(await pedido.json().catch(() => undefined), s);
  return Response.json(r, { status: r.ok ? 200 : 422 });
}

const TOPE_POR_HORA = 60; // pedidos web en total: frena un robot sin molestar a nadie

export async function recibirPedidoWeb(datos: unknown, s: Pick<Servicios, "db"> & { avisos?: Pick<Servicios, "negocio" | "whatsapp"> }): Promise<ResultadoWeb> {
  const r = PedidoWeb.safeParse(datos);
  if (!r.success) return { ok: false, error: "Revisá los datos: faltan completar o hay alguno mal escrito." };
  const d = r.data;
  const telefono = normalizarTelefono(d.telefono);
  if (!telefono) return { ok: false, error: "Revisá el teléfono. Escribilo con código de área, por ejemplo 11 1234-5678." };
  const { rows } = await s.db.query<{ n: number }>(
    "select count(*)::int as n from consultas where origen = 'formulario' and creado > now() - interval '1 hour'");
  if (rows[0]!.n >= TOPE_POR_HORA) return { ok: false, error: "No pudimos tomar el pedido ahora. Escribinos por WhatsApp." };

  const productos = await leerCatalogo(s.db);
  const cuenta = cotizar(productos, d.items, d.medio_pago);
  const nombres: string[] = [];
  for (const i of d.items) {
    const p = productos.find((x) => x.id === i.id);
    if (!p) return { ok: false, error: "Uno de los productos ya no está disponible. Actualizá la página." };
    if (p.lote && i.cantidad % p.lote) return { ok: false, error: `${p.nombre} se vende de a ${p.lote}.` };
    nombres.push(`${i.cantidad} x ${p.nombre}`);
  }
  const resumen = [nombres.join(", "), d.entrega === "retiro" ? "Retira en San Telmo" : "Con envío", `Paga en ${d.medio_pago}`, d.comentarios]
    .filter(Boolean).join(". ");
  const contacto = await guardarContacto(s.db, { nombre: d.nombre, telefono, email: d.email || undefined }, "formulario");
  const consulta = await crearConsulta(s.db, {
    contacto: contacto.id, categoria: "pedido", responsable: "luca", resumen, origen: "formulario", fecha_evento: d.fecha || null,
    // Si algo no tiene precio, el pedido entra igual y una persona completa el total.
    pedido: cuenta.ok ? { medio_pago: d.medio_pago, detalle: cuenta.lineas, total: cuenta.total } : undefined,
  });
  if (s.avisos) {
    await avisarEquipo({ db: s.db, ...s.avisos }, consulta, "pedido", { nombre: d.nombre, telefono }, resumen);
  }
  return { ok: true, total: cuenta.ok ? cuenta.total : null };
}
