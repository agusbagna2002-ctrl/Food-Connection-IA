// Charla de prueba con la IA, desde el panel. Usa el mismo código que WhatsApp sobre la misma base, dentro de una transacción que
// siempre se deshace: el catálogo es el real y no queda guardado ni un cliente, ni un pedido, ni un mensaje. Lo que hace falta para
// seguir la charla viaja a la pantalla y vuelve con el próximo mensaje.
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { atender, type Suceso } from "./atender";
import { type Base, guardarEntrante } from "./base";
import { leerNegocio, type Negocio } from "./config";

const Fila = z.record(z.string(), z.unknown());
export const EstadoPrueba = z.object({
  contactos: z.tuple([Fila.and(z.object({ id: z.number(), bsuid: z.string().startsWith("prueba-") }))]),
  mensajes: z.array(Fila).max(400), presupuestos: z.array(Fila).max(200), consultas: z.array(Fila).max(50),
});
export type EstadoPrueba = z.infer<typeof EstadoPrueba>;
const TABLAS = ["contactos", "mensajes", "presupuestos", "consultas"] as const; // en este orden, por las referencias

export type TurnoDePrueba = { estado: EstadoPrueba; /** Si un control frenó lo que iba a contestar la IA. */ frenada?: string };
export class FalloPrueba extends Error {}

/** Sin teléfonos cargados también se puede probar: los enlaces muestran uno de ejemplo. */
export function negocioDePrueba(env: Record<string, string | undefined> = process.env): { negocio: Negocio; deEjemplo: boolean } {
  try {
    return { negocio: leerNegocio(env), deEjemplo: false };
  } catch {
    const ejemplo = "5491100000000";
    return { negocio: leerNegocio({ CLAUDE_MODEL: env.CLAUDE_MODEL, TELEFONO_ADMINISTRACION: ejemplo, TELEFONO_LUCA: ejemplo, TELEFONO_NICO: ejemplo }), deEjemplo: true };
  }
}

function porQue(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "Claude rechazó la clave. Revisá ANTHROPIC_API_KEY en Vercel.";
  if (e instanceof Anthropic.APIError && /credit balance|billing/i.test(e.message)) return "La cuenta de Claude no tiene crédito. Hay que cargarle en la consola de Claude.";
  if (e instanceof Anthropic.RateLimitError) return "Se llegó al límite de uso de la cuenta de Claude. Probá de nuevo en un minuto.";
  if (e instanceof Anthropic.NotFoundError) return "Claude no encuentra el modelo. Revisá CLAUDE_MODEL en Vercel.";
  return "Claude no contestó. Probá de nuevo.";
}

/** `conexion` tiene que ser una sola, no un grupo de conexiones: si no, la transacción no vale. */
export async function probar(conexion: Base, claude: Anthropic, negocio: Negocio, texto: string, previo?: EstadoPrueba): Promise<TurnoDePrueba> {
  const sucesos: Suceso[] = [];
  await conexion.query("begin");
  try {
    if (previo) {
      for (const t of TABLAS) {
        await conexion.query(`insert into ${t} overriding system value select * from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(previo[t])]);
      }
    }
    const contacto = (await guardarEntrante(conexion, {
      waId: `prueba-${randomUUID()}`, bsuid: previo?.contactos[0].bsuid ?? `prueba-${randomUUID()}`, nombre: "Cliente de prueba", texto,
    }))!;
    await atender({
      db: conexion, claude, negocio, anotar: (s) => sucesos.push(s),
      whatsapp: { enviarTexto: async () => undefined, avisar: async () => false }, // nunca sale nada
    }, contacto, 0);
    const fallo = sucesos.find((s) => s.tipo === "fallo");
    if (fallo) throw new FalloPrueba(porQue(fallo.error));
    const estado: Record<string, unknown> = {};
    for (const t of TABLAS) {
      estado[t] = (await conexion.query<{ f: unknown }>(`select to_jsonb(t) as f from ${t} t where ${t === "contactos" ? "id" : "contacto_id"} = $1 order by id`, [contacto])).rows.map((r) => r.f);
    }
    const freno = sucesos.find((s) => s.tipo === "freno");
    return { estado: EstadoPrueba.parse(estado), ...(freno && { frenada: freno.texto }) };
  } finally {
    await conexion.query("rollback");
  }
}
