import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Base } from "./base";
import type { Rol } from "./permisos";

const derivar = promisify(scrypt) as (clave: string, sal: string, largo: number) => Promise<Buffer>;
const huella = (token: string) => createHash("sha256").update(token).digest("hex");
export const DIAS_SESION = 14;

/** Si ya estaba, le cambia el nombre y la contraseña y conserva su permiso. */
export async function crearUsuario(db: Base, email: string, nombre: string, clave: string, rol: Rol): Promise<void> {
  if (clave.length < 10) throw new Error("La contraseña necesita al menos 10 caracteres.");
  const sal = randomBytes(16).toString("hex");
  const cifrada = `${sal}:${(await derivar(clave, sal, 64)).toString("hex")}`;
  const { rows } = await db.query<{ id: string }>(
    `insert into usuarios (email, nombre, clave, rol) values (lower($1), $2, $3, $4)
     on conflict (email) do update set nombre = $2, clave = $3, fallos = 0, bloqueado_hasta = null returning id::text`, [email, nombre, cifrada, rol]);
  await db.query("delete from sesiones where usuario_id = $1", [rows[0]!.id]);
}

/** Devuelve una contraseña al azar. Si la persona ya estaba, se la cambia y le cierra las sesiones. */
export async function agregarAlEquipo(db: Base, email: string, nombre: string, rol: Rol): Promise<string> {
  const clave = randomBytes(12).toString("base64url");
  await crearUsuario(db, email, nombre, clave, rol);
  return clave;
}

export type Persona = { id: string; nombre: string; email: string; rol: Rol };
export const equipo = async (db: Base): Promise<Persona[]> =>
  (await db.query<Persona>("select id::text, nombre, email, rol from usuarios order by nombre, id")).rows;

// Bloquea a los administradores mientras decide, para que dos cambios a la vez no dejen al equipo sin ninguno.
const QUEDA_OTRO = "with admins as (select id from usuarios where rol = 'administrador' order by id for update)";
const SE_PUEDE = "(rol <> 'administrador' or exists (select 1 from admins where id <> $1))";

/** Devuelve false si es el último administrador o si ya no está. */
export const cambiarRol = async (db: Base, id: string, rol: Rol): Promise<boolean> =>
  (await db.query(`${QUEDA_OTRO} update usuarios set rol = $2 where id = $1 and ($2 = 'administrador' or ${SE_PUEDE}) returning id`, [id, rol])).rows.length > 0;

/** Le saca el acceso y le cierra las sesiones. Lo que cargó queda, con su nombre. Mismo límite que `cambiarRol`. */
export const quitarDelEquipo = async (db: Base, id: string): Promise<boolean> =>
  (await db.query(`${QUEDA_OTRO} delete from usuarios where id = $1 and ${SE_PUEDE} returning id`, [id])).rows.length > 0;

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

export type Usuario = Omit<Persona, "email">;
export const usuarioDeSesion = async (db: Base, token: string): Promise<Usuario | undefined> =>
  (await db.query<Usuario>(
    "select u.id::text, u.nombre, u.rol from sesiones s join usuarios u on u.id = s.usuario_id where s.token = $1 and s.vence > now()", [huella(token)])).rows[0];

export const cerrarSesion = (db: Base, token: string) => db.query("delete from sesiones where token = $1", [huella(token)]);
