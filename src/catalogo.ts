import type { Base } from "./base";

export type Producto = {
  id: string; rubro: string; nombre: string; incluye: string | null; personas: number | null; unidad: string | null;
  lote: number | null; efectivo: number | null; transferencia: number | null; hasta: string | null;
};

export const hoyEnArgentina = (ahora = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(ahora);

/** Lo que la IA puede ofrecer: activo y vigente. */
export const leerCatalogo = async (db: Base, ahora = new Date()): Promise<Producto[]> =>
  (await db.query<Producto>(
    `select id, rubro, nombre, incluye, personas, unidad, lote, efectivo, transferencia, hasta::text as hasta
     from productos where activo and (hasta is null or hasta >= $1::date) order by orden, nombre`, [hoyEnArgentina(ahora)])).rows;
