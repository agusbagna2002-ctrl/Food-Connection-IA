import type { Entorno } from "./config";
import { atender, type Servicios } from "./atender";
import { guardarEntrante } from "./base";
import { firmaValida, leerMensajes } from "./whatsapp";

export function verificar(pedido: Request, entorno: Entorno): Response {
  const q = new URL(pedido.url).searchParams;
  return q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === entorno.WHATSAPP_VERIFY_TOKEN
    ? new Response(q.get("hub.challenge") ?? "")
    : new Response("No autorizado", { status: 403 });
}

/** Guarda y contesta 200 enseguida; la respuesta de la IA sigue en segundo plano. */
export async function recibir(
  pedido: Request, entorno: Entorno, servicios: Servicios, enSegundoPlano: (p: Promise<unknown>) => void, espera?: number,
): Promise<Response> {
  const cuerpo = await pedido.text();
  if (!firmaValida(cuerpo, pedido.headers.get("x-hub-signature-256"), entorno.WHATSAPP_APP_SECRET)) {
    return new Response("Firma inválida", { status: 401 });
  }
  const contactos = new Set<string>();
  for (const m of leerMensajes(JSON.parse(cuerpo), entorno.WHATSAPP_PHONE_NUMBER_ID)) {
    const id = await guardarEntrante(servicios.db, m);
    if (id) contactos.add(id);
  }
  for (const id of contactos) {
    enSegundoPlano(atender(servicios, id, espera).catch((error) => console.error("No se pudo atender", { id, error })));
  }
  return new Response("ok");
}
