import Anthropic from "@anthropic-ai/sdk";
import pg from "pg";
import { actualizarTablas } from "./actualizaciones";
import type { Servicios } from "./atender";
import type { Base } from "./base";
import { leerEntorno, leerNegocio } from "./config";
import { crearWhatsApp } from "./whatsapp";

// Se arma en el primer uso: así el panel funciona aunque WhatsApp todavía no esté configurado.
const global = globalThis as { fcBase?: Conexiones };
type Conexiones = Base & { /** Corre todo en una sola conexión, para una transacción. */ aparte<T>(que: (conexion: Base) => Promise<T>): Promise<T> };

export function base(): Conexiones {
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
  return (global.fcBase ??= conectar(process.env.DATABASE_URL));
}

/** Antes de la primera consulta pone la base al día, así una versión nueva se publica sin pasos a mano. */
function conectar(url: string): Conexiones {
  const grupo = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000 });
  const pool = grupo as unknown as Base;
  let alDia: Promise<void> | undefined;
  const ponerAlDia = () => (alDia ??= actualizarTablas(pool).catch((e) => { alDia = undefined; throw e; }));
  return {
    query: async (sql, valores) => {
      await ponerAlDia();
      return pool.query(sql, valores);
    },
    aparte: async (que) => {
      await ponerAlDia();
      const conexion = await grupo.connect();
      let sana = false;
      try {
        const r = await que(conexion as unknown as Base);
        sana = true;
        return r;
      } finally {
        conexion.release(!sana); // si algo falló se cierra, y Postgres deshace lo que haya quedado abierto
      }
    },
  };
}

/** Los avisos al equipo son opcionales: sin plantilla, lo que entra por la web igual queda en el tablero. */
export const avisos = (): Pick<Servicios, "negocio" | "whatsapp"> | undefined =>
  process.env.WHATSAPP_PLANTILLA_AVISO ? { negocio: leerNegocio(), whatsapp: crearWhatsApp(leerEntorno()) } : undefined;

export const claude = () => new Anthropic({ timeout: 45_000, maxRetries: 1 });

export function servicios(): Servicios {
  return {
    db: base(),
    claude: claude(),
    whatsapp: crearWhatsApp(leerEntorno()),
    negocio: leerNegocio(),
  };
}
