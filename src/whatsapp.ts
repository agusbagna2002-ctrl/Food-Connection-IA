import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Entrante } from "./base";
import type { Entorno } from "./config";

export function firmaValida(cuerpo: string, firma: string | null, secreto: string): boolean {
  const esperada = Buffer.from(`sha256=${createHmac("sha256", secreto).update(cuerpo).digest("hex")}`);
  const recibida = Buffer.from(firma ?? "");
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}

const Mensaje = z.object({
  id: z.string(),
  type: z.string(),
  from: z.string().optional(),
  from_user_id: z.string().optional(),
  group_id: z.string().optional(),
  text: z.object({ body: z.string() }).optional(),
  button: z.object({ text: z.string() }).optional(),
  image: z.object({ caption: z.string().optional() }).optional(),
  document: z.object({ caption: z.string().optional() }).optional(),
  // Solo viene en el primer mensaje de quien tocó un anuncio. Si trae algo raro se ignora, para no perder el mensaje.
  referral: z.object({ source_url: z.string().optional(), headline: z.string().optional(), body: z.string().optional() }).optional().catch(undefined),
});
const Aviso = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      field: z.string(),
      value: z.object({
        metadata: z.object({ phone_number_id: z.string() }).optional(),
        contacts: z.array(z.object({
          wa_id: z.string().optional(),
          user_id: z.string().optional(),
          profile: z.object({ name: z.string().optional() }).optional(),
        })).optional(),
        messages: z.array(Mensaje).optional(),
      }),
    })),
  })),
});

function aTexto(m: z.infer<typeof Mensaje>): string | undefined {
  const pie = m.image?.caption ?? m.document?.caption;
  switch (m.type) {
    case "text": return m.text?.body;
    case "button": return m.button?.text;
    case "audio": return "[Mandó un audio. No podés escucharlo: pedile que lo escriba.]";
    case "image":
    case "document": return `[Mandó una imagen o archivo que no podés ver. Puede ser un comprobante.]${pie ? ` ${pie}` : ""}`;
    case "reaction":
    case "system": return undefined;
    default: return `[Mandó algo que no podés ver, de tipo ${m.type}.]`;
  }
}

export function leerMensajes(json: unknown, numeroPropio: string): Entrante[] {
  const salida: Entrante[] = [];
  for (const { field, value } of Aviso.parse(json).entry.flatMap((e) => e.changes)) {
    if (field !== "messages" || value.metadata?.phone_number_id !== numeroPropio) continue;
    for (const m of value.messages ?? []) {
      const texto = aTexto(m)?.trim();
      if (!texto || m.group_id || (!m.from && !m.from_user_id)) continue;
      const ficha = value.contacts?.find((c) => (m.from && c.wa_id === m.from) || (m.from_user_id && c.user_id === m.from_user_id));
      salida.push({
        waId: m.id, texto: texto.slice(0, 4000), telefono: m.from,
        bsuid: m.from_user_id ?? ficha?.user_id, nombre: ficha?.profile?.name, anuncio: m.referral,
      });
    }
  }
  return salida;
}

export type Destinatario = { telefono: string | null; bsuid: string | null };
export type WhatsApp = {
  enviarTexto(a: Destinatario, texto: string): Promise<string | undefined>;
  /** false si no hay plantilla configurada */
  avisar(telefono: string, datos: string[]): Promise<boolean>;
};

export function crearWhatsApp(entorno: Entorno, pedir: typeof fetch = fetch): WhatsApp {
  async function enviar(cuerpo: object): Promise<string | undefined> {
    const r = await pedir(`https://graph.facebook.com/${entorno.WHATSAPP_API_VERSION}/${entorno.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${entorno.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...cuerpo }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error(`WhatsApp respondió ${r.status}: ${(await r.text()).slice(0, 500)}`);
    return ((await r.json()) as { messages?: { id: string }[] }).messages?.[0]?.id;
  }
  return {
    enviarTexto: (a, texto) => enviar({
      ...(a.telefono ? { to: a.telefono } : { recipient: a.bsuid }),
      type: "text", text: { body: texto, preview_url: false },
    }),
    async avisar(telefono, datos) {
      if (!entorno.WHATSAPP_PLANTILLA_AVISO) return false;
      await enviar({
        to: telefono, type: "template",
        template: {
          name: entorno.WHATSAPP_PLANTILLA_AVISO, language: { code: "es_AR" },
          // Las variables de una plantilla no admiten saltos de línea.
          components: [{ type: "body", parameters: datos.map((d) => ({ type: "text", text: d.replace(/\s+/g, " ").trim() || "-" })) }],
        },
      });
      return true;
    },
  };
}
