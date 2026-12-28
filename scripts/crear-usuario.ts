// Uso: npm run usuario -- mail@ejemplo.com "Nombre" [administrador | data_entry | lector]
// Muestra una contraseña al azar una sola vez. Si el usuario ya existe, se la cambia y conserva su permiso.
import pg from "pg";
import type { Base } from "../src/base";
import { ROLES, type Rol } from "../src/permisos";
import { agregarAlEquipo } from "../src/usuarios";

const [email, nombre, rol = "administrador"] = process.argv.slice(2);
if (!email?.includes("@") || !nombre || !Object.hasOwn(ROLES, rol)) throw new Error('Uso: npm run usuario -- mail@ejemplo.com "Nombre" [administrador | data_entry | lector]');
if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL en .env");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const clave = await agregarAlEquipo(db as unknown as Base, email, nombre, rol as Rol);
await db.end();
console.log(`Usuario ${email} listo. Contraseña: ${clave}`);
