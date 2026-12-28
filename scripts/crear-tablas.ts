import { readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env");
const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  for (const archivo of ["001_tablas.sql", "002_catalogo_inicial.sql"]) {
    await db.query(await readFile(new URL(`../sql/${archivo}`, import.meta.url), "utf8"));
  }
  console.log("Tablas y catálogo inicial listos.");
} finally {
  await db.end();
}
