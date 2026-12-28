import { z } from "zod";

const telefono = z.string().regex(/^\d{10,15}$/, "solo números, con código de país (549...)");
const opcional = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === "" ? undefined : v), t.optional());

const Entorno = z.object({
  WHATSAPP_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().min(1),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_API_VERSION: z.string().default("v26.0"),
  WHATSAPP_PLANTILLA_AVISO: opcional(z.string()), // sin plantilla no sale el aviso interno
});

const Negocio = z.object({
  CLAUDE_MODEL: z.string().default("claude-haiku-5-5"),
  TELEFONO_ADMINISTRACION: telefono,
  TELEFONO_LUCA: opcional(telefono),
  TELEFONO_NICO: opcional(telefono),
});

export type Negocio = z.infer<typeof Negocio>;
export type Entorno = z.infer<typeof Entorno>;

export const leerEntorno = (env: Record<string, string | undefined> = process.env): Entorno => Entorno.parse(env);
export const leerNegocio = (env: Record<string, string | undefined> = process.env): Negocio => Negocio.parse(env);
