import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Base } from "./base";

const derivar = promisify(scrypt) as (clave: string, sal: string, largo: number) => Promise<Buffer>;
const huella = (token: string) => createHash("sha256").update(token).digest("hex");
export const DIAS_SESION = 14;

export async function crearUsuario(db: Base, email: string, nombre: string, clave: string): Promise<void> {
  if (clave.length < 10) throw new Error("La contraseña necesita al menos 10 caracteres.");
  const sal = randomBytes(16).toString("hex");
  const cifrada = `${sal}:${(await derivar(clave, sal, 64)).toString("hex")}`;
  const { rows } = await db.query<{ id: string }>(
    `insert into usuarios (email, nombre, clave) values (lower($1), $2, $3)
     on conflict (email) do update set nombre = $2, clave = $3, fallos = 0, bloqueado_hasta = null returning id::text`, [email, nombre, cifrada]);
  await db.query("delete from sesiones where usuario_id = $1", [rows[0]!.id]);
}

/** Devuelve una contraseña al azar. Si la persona ya estaba, se la cambia y le cierra las sesiones. */
export async function agregarAlEquipo(db: Base, email: string, nombre: string): Promise<string> {
  const clave = randomBytes(12).toString("base64url");
  await crearUsuario(db, email, nombre, clave);
  return clave;
}

export const equipo = async (db: Base): Promise<{ nombre: string; email: string }[]> =>
  (await db.query<{ nombre: string; email: string }>("select nombre, email from usuarios order by nombre, id")).rows;

/** Devuelve el valor para la cookie, o undefined si no puede entrar. */
export async function ingresar(db: Base, email: string, clave: string): Promise<string | undefined> {
  const { rows } = await db.query<{ id: string; clave: string; bloqueado: boolean }>(
    "select id::text, clave, coalesce(bloqueado_hasta > now(), false) as bloqueado from usuarios where email = lower($1)", [email]);
  const u = rows[0];
  const [sal, esperada] = (u?.clave ?? `x:${"0".repeat(128)}`).split(":") as [string, string];
  const correcta = timingSafeEqual(await derivar(clave, sal, 64), Buffer.from(esperada, "hex"));
  if (!u || u.bloqueado) return undefined;
  if (!correcta) {
    await db.query(
      `update usuarios set fallos = case when fallos >= 7 then 0 else fallos + 1 end,
         bloqueado_hasta = case when fallos >= 7 then now() + interval '15 minutes' end where id = $1`, [u.id]);
    return undefined;
  }
  const token = randomBytes(32).toString("base64url");
  await db.query("update usuarios set fallos = 0, bloqueado_hasta = null where id = $1", [u.id]);
  await db.query("delete from sesiones where vence < now()");
  await db.query("insert into sesiones (token, usuario_id, vence) values ($1, $2, now() + make_interval(days => $3::int))", [huella(token), u.id, DIAS_SESION]);
  return token;
}

export const usuarioDeSesion = async (db: Base, token: string): Promise<{ nombre: string } | undefined> =>
  (await db.query<{ nombre: string }>(
    "select u.nombre from sesiones s join usuarios u on u.id = s.usuario_id where s.token = $1 and s.vence > now()", [huella(token)])).rows[0];

export const cerrarSesion = (db: Base, token: string) => db.query("delete from sesiones where token = $1", [huella(token)]);
