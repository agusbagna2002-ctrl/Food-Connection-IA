import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Base } from "./base";
import { actualizarTablas } from "./actualizaciones";
import { base } from "./servicios";
import { crearUsuario } from "./usuarios";

export type Falta = "base" | "clave" | "usuario";

const claveInicial = () => {
  const c = process.env.CLAVE_INICIAL?.trim() ?? "";
  return c.length >= 12 ? c : undefined;
};

export async function hayUsuarios(db: Base): Promise<boolean> {
  try {
    return (await db.query("select 1 from usuarios limit 1")).rows.length > 0;
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") return false; // todavía no se crearon las tablas
    throw e;
  }
}

/** Lo primero que falta para poder usar la app, o undefined si ya está lista. */
export async function queFalta(): Promise<Falta | undefined> {
  if (!process.env.DATABASE_URL) return "base";
  if (await hayUsuarios(base())) return undefined;
  return claveInicial() ? "usuario" : "clave";
}

/** Se puede repetir: no borra nada ni pisa productos ya editados. */
export async function crearTablas(db: Base): Promise<void> {
  const correr = async (archivo: string) => db.query(await readFile(join(process.cwd(), "sql", archivo), "utf8"));
  await correr("001_tablas.sql");
  // El catálogo inicial va solo la primera vez: después volverían los productos que el equipo eliminó.
  const { rows } = await db.query("select 1 where to_regclass('rubros') is null and not exists (select 1 from productos)");
  if (rows.length) await correr("002_catalogo_inicial.sql");
  await actualizarTablas(db);
}

const huella = (t: string) => createHash("sha256").update(t).digest();

/** Crea las tablas y el primer usuario. Devuelve el error, si hubo. */
export async function preparar(d: { nombre: string; email: string; clave: string; instalacion: string }, db?: Base): Promise<string | undefined> {
  const esperada = claveInicial();
  if (!process.env.DATABASE_URL || !esperada) return "Todavía falta configurar algo en Vercel. Recargá esta página.";
  if (!timingSafeEqual(huella(d.instalacion.trim()), huella(esperada))) return "La clave inicial no coincide con la que cargaste en Vercel.";
  db ??= base();
  if (await hayUsuarios(db)) return "La app ya tiene usuarios. Entrá con tu mail y contraseña.";
  await crearTablas(db);
  await crearUsuario(db, d.email, d.nombre, d.clave, "administrador");
}
