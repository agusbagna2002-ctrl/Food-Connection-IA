// Charla con la IA en la terminal, sin WhatsApp y con una base temporal en memoria.
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import Anthropic from "@anthropic-ai/sdk";
import { PGlite } from "@electric-sql/pglite";
import { atender } from "../src/atender";
import { type Base, guardarEntrante } from "../src/base";
import { leerNegocio } from "../src/config";

const db = new PGlite();
for (const archivo of ["001_tablas.sql", "002_catalogo_inicial.sql"]) {
  await db.exec(await readFile(new URL(`../sql/${archivo}`, import.meta.url), "utf8"));
}
const servicios = {
  db: db as unknown as Base,
  claude: new Anthropic(),
  negocio: leerNegocio(),
  whatsapp: {
    enviarTexto: async (_: unknown, texto: string) => { console.log(`\nIA: ${texto}\n`); return undefined; },
    avisar: async (telefono: string, datos: string[]) => { console.log(`[Aviso interno a ${telefono}] ${datos.join(" | ")}\n`); return true; },
  },
};
console.log("Escribí como si fueras clienta. Para salir: Ctrl+C.\n");
const consola = createInterface({ input: process.stdin, output: process.stdout });
for (let n = 1; ; n++) {
  const texto = (await consola.question("Vos: ")).trim();
  if (!texto) continue;
  const id = await guardarEntrante(servicios.db, { waId: `local-${n}`, telefono: "5491100000000", nombre: "Prueba", texto });
  await atender(servicios, id!, 0);
}
