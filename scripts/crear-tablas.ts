import pg from "pg";
import type { Base } from "../src/base";
import { crearTablas } from "../src/preparacion";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env");
const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  await crearTablas(db as unknown as Base);
  console.log("Tablas y catálogo inicial listos.");
} finally {
  await db.end();
}
