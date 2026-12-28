import Anthropic from "@anthropic-ai/sdk";
import pg from "pg";
import type { Servicios } from "./atender";
import type { Base } from "./base";
import { leerEntorno, leerNegocio } from "./config";
import { crearWhatsApp } from "./whatsapp";

// Se arma en el primer uso: así el panel funciona aunque WhatsApp todavía no esté configurado.
const global = globalThis as { fcPool?: pg.Pool };

export function base(): Base {
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
  global.fcPool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5000 });
  return global.fcPool as unknown as Base;
}

/** Los avisos al equipo son opcionales: sin plantilla, lo que entra por la web igual queda en el tablero. */
export const avisos = (): Pick<Servicios, "negocio" | "whatsapp"> | undefined =>
  process.env.WHATSAPP_PLANTILLA_AVISO ? { negocio: leerNegocio(), whatsapp: crearWhatsApp(leerEntorno()) } : undefined;

export function servicios(): Servicios {
  return {
    db: base(),
    claude: new Anthropic({ timeout: 45_000, maxRetries: 1 }),
    whatsapp: crearWhatsApp(leerEntorno()),
    negocio: leerNegocio(),
  };
}
