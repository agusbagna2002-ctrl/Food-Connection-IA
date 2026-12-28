import Papa from "papaparse";
import { z } from "zod";
import type { Base, Tipo } from "./base";
import { cambiar, cargar, quienCarga } from "./cambios";
import { normalizarCuit, normalizarDni } from "./documentos";
import type { Valores } from "./propiedades";
import { normalizarTelefono } from "./telefono";

export type DatosContacto = {
  nombre?: string; apellido?: string; dni?: string; cuit?: string; fuente?: string; telefono?: string; email?: string; empresa?: string; notas?: string; id_externo?: string; tipo?: Tipo; propiedades?: Valores;
};

/**
 * Crea el contacto o, si ya existe con ese teléfono, mail o id externo, completa lo que le falta.
 * Nunca pisa un dato ya cargado.
 */
export async function guardarContacto(
  db: Base, d: DatosContacto, origen: "manual" | "planilla" | "formulario" | "catalogo", autor?: string,
): Promise<{ id: string; nuevo: boolean }> {
  const quien = quienCarga(origen, autor);
  const v = [d.nombre ?? null, d.telefono ?? null, d.email?.toLowerCase() ?? null, d.empresa ?? null, d.notas ?? null, d.id_externo ?? null, d.tipo ?? null,
    d.apellido ?? null, d.dni ?? null, d.cuit ?? null, d.fuente ?? null, JSON.stringify(d.propiedades ?? {})];
  const nuevo = await cargar(db, "contactos",
    `insert into contactos (nombre, telefono, email, empresa, notas, id_externo, tipo, apellido, dni, cuit, fuente, propiedades, origen)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13) on conflict do nothing`, [...v, origen], quien);
  if (nuevo) return { id: nuevo, nuevo: true };
  const [existente] = await cambiar(db, "contactos",
    `id = (select id from contactos where telefono = $2 or email = $3 or id_externo = $6
           order by (telefono = $2) desc nulls last, (email = $3) desc nulls last limit 1)`,
    `nombre = coalesce(nombre, $1), empresa = coalesce(empresa, $4), notas = coalesce(notas, $5), tipo = coalesce(tipo, $7),
       dni = coalesce(dni, $9), cuit = coalesce(cuit, $10), fuente = coalesce(fuente, $11), propiedades = $12::jsonb || propiedades,
       -- si el nombre cargado ya trae el apellido, no se repite
       apellido = coalesce(apellido, case when strpos(lower(coalesce(nombre, '')), lower($8::text)) = 0 then $8 end),
       telefono = coalesce(telefono, case when not exists (select 1 from contactos where telefono = $2) then $2 end),
       email = coalesce(email, case when not exists (select 1 from contactos where email = $3) then $3 end),
       id_externo = coalesce(id_externo, case when not exists (select 1 from contactos where id_externo = $6) then $6 end)`, v, quien);
  return { id: existente!, nuevo: false };
}

// ---- Planillas ----

type CampoPlanilla = Exclude<keyof DatosContacto, "tipo" | "propiedades">;
const COLUMNAS: Record<CampoPlanilla, string[]> = {
  nombre: ["nombre", "nombre y apellido", "nombre completo", "cliente", "contacto", "name"],
  telefono: ["telefono", "celular", "whatsapp", "tel", "movil", "phone", "telefono/whatsapp"],
  email: ["email", "mail", "e-mail", "correo", "correo electronico"],
  apellido: ["apellido", "apellidos", "last name"],
  dni: ["dni", "documento"],
  cuit: ["cuit", "cuil", "cuit/cuil"],
  fuente: ["origen", "origen del contacto", "como nos conocio"],
  empresa: ["empresa", "compania", "razon social", "company"],
  notas: ["notas", "nota", "comentarios", "observaciones"],
  id_externo: ["id_externo", "id externo", "id"],
};
const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

export type Importacion = { nuevos: number; completados: number; salteados: { fila: number; motivo: string }[] };

export function leerArchivo(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // así guarda Excel los CSV en muchas compus
  }
}

export async function importarContactos(db: Base, csv: string, autor?: string): Promise<Importacion> {
  const { data, meta } = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: "greedy", transformHeader: plano });
  const columna = (campo: CampoPlanilla) => COLUMNAS[campo].find((c) => meta.fields?.includes(c));
  if (!columna("telefono") && !columna("email")) {
    throw new Error("No encontré una columna de teléfono ni de mail. Revisá los títulos de la primera fila.");
  }
  const r: Importacion = { nuevos: 0, completados: 0, salteados: [] };
  for (const [i, fila] of data.entries()) {
    const valor = (campo: CampoPlanilla) => {
      const c = columna(campo);
      return (c && fila[c]?.trim().replace(/^'(?=[=+\-@])/, "")) || undefined;
    };
    const telefono = valor("telefono");
    const normalizado = telefono && normalizarTelefono(telefono);
    const email = z.email().safeParse(valor("email")).data;
    if (!normalizado && !email) {
      r.salteados.push({ fila: i + 2, motivo: telefono ? `teléfono no válido: ${telefono}` : "sin teléfono ni mail válido" });
      continue;
    }
    const { nuevo } = await guardarContacto(db, {
      nombre: valor("nombre"), telefono: normalizado, email, empresa: valor("empresa"), notas: valor("notas"), id_externo: valor("id_externo"),
      apellido: valor("apellido"), dni: normalizarDni(valor("dni") ?? ""), cuit: normalizarCuit(valor("cuit") ?? ""), fuente: valor("fuente"),
    }, "planilla", autor);
    nuevo ? r.nuevos++ : r.completados++;
  }
  return r;
}

/** El apóstrofo evita que Excel ejecute como fórmula un texto que escribió un cliente. */
export const aCsv = (filas: Record<string, unknown>[]): string =>
  "\uFEFF" + Papa.unparse(filas.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) =>
    [k, v instanceof Date ? v.toISOString() : typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v]))));
