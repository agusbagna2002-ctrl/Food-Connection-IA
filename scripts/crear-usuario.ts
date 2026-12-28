// Uso: npm run usuario -- mail@ejemplo.com "Nombre"
// Muestra una contraseña al azar una sola vez. Si el usuario ya existe, se la cambia.
import { randomBytes } from "node:crypto";
import pg from "pg";
import type { Base } from "../src/base";
import { crearUsuario } from "../src/usuarios";

const [email, nombre] = process.argv.slice(2);
if (!email?.includes("@") || !nombre) throw new Error('Uso: npm run usuario -- mail@ejemplo.com "Nombre"');
if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL en .env");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const clave = randomBytes(12).toString("base64url");
await crearUsuario(db as unknown as Base, email, nombre, clave);
await db.end();
console.log(`Usuario ${email} listo. Contraseña: ${clave}`);
