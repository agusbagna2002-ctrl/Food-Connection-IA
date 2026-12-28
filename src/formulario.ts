import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { avisarEquipo, type Servicios } from "./atender";
import { crearConsulta } from "./base";
import { guardarContacto } from "./contactos";
import { categoriaDeAsunto, REPARTO } from "./derivacion";
import { normalizarTelefono } from "./telefono";

const texto = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const Envio = z.object({
  nombre: texto(120), telefono: texto(40), email: texto(200), empresa: texto(120), asunto: texto(200), mensaje: texto(4000),
});

const huella = (t: string) => createHash("sha256").update(t).digest();

export function claveValida(pedido: Request, clave: string): boolean {
  const recibida = pedido.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return timingSafeEqual(huella(recibida), huella(clave));
}

/** Lo llama la WordPress, de servidor a servidor, con una clave compartida. */
export async function recibirFormulario(
  pedido: Request, clave: string, s: Pick<Servicios, "db"> & { avisos?: Pick<Servicios, "negocio" | "whatsapp"> },
): Promise<Response> {
  if (!claveValida(pedido, clave)) return Response.json({ error: "Clave inválida" }, { status: 401 });

  const envio = Envio.safeParse(await pedido.json().catch(() => undefined));
  if (!envio.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  const d = envio.data;
  const telefono = d.telefono && normalizarTelefono(d.telefono);
  const email = z.email().safeParse(d.email).data;
  if (!telefono && !email) return Response.json({ error: "Falta un teléfono o un mail válido" }, { status: 422 });

  const { id } = await guardarContacto(s.db, { nombre: d.nombre, telefono, email, empresa: d.empresa }, "formulario");
  const categoria = categoriaDeAsunto(d.asunto ?? "");
  const resumen = [d.asunto, d.mensaje].filter(Boolean).join(": ") || "Sin mensaje";
  const consulta = await crearConsulta(s.db, { contacto: id, categoria, responsable: REPARTO[categoria], resumen, origen: "formulario" });
  if (s.avisos) await avisarEquipo({ db: s.db, ...s.avisos }, consulta, categoria, { nombre: d.nombre ?? null, telefono: telefono ?? null }, resumen);
  return Response.json({ ok: true });
}
