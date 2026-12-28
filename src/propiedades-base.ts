// Propiedades que crea el equipo: definiciones, validación y guardado. Los valores van en la columna `propiedades` de cada tabla.
import { z } from "zod";
import type { Base } from "./base";
import { cambiar, OBJETOS, type Objeto, type Quien } from "./cambios";
import {
  conOpciones, conRango, leerRango, limite, nombreInterno, reservado, TIPOS_PROPIEDAD, VACIO, valorLegible,
  type Filtros, type OpcionPropiedad, type Propiedad, type TipoPropiedad, type Valor, type Valores,
} from "./propiedades";
import { DEL_SISTEMA, ID_SISTEMA, sistemaDe, type Ajuste, type DelSistema } from "./sistema";
import { plano } from "./texto";

const COLUMNAS = "id::text, objeto, nombre, etiqueta, tipo, grupo, opciones, obligatoria, orden, archivada";
export const propiedadesDe = async (db: Base, objeto: Objeto, conArchivadas = false): Promise<Propiedad[]> =>
  (await db.query<Propiedad>(`select ${COLUMNAS} from propiedades where objeto = $1 and (not archivada or $2) order by orden, id`, [objeto, conArchivadas])).rows;
export const verPropiedad = async (db: Base, id: string): Promise<Propiedad | undefined> =>
  (await db.query<Propiedad>(`select ${COLUMNAS} from propiedades where id = $1`, [id])).rows[0];

const ajustesDe = async (db: Base): Promise<Ajuste[]> => (await db.query<Ajuste>("select objeto, nombre, etiqueta, grupo, orden, obligatoria, opciones from propiedades_sistema")).rows;
export const delSistema = async (db: Base, objeto: Objeto): Promise<DelSistema[]> => sistemaDe(objeto, await ajustesDe(db));
export type Definiciones = Record<Objeto, { sistema: DelSistema[]; propias: Propiedad[] }>;
/** Todas, con las archivadas, para que el historial las siga nombrando. */
export async function definiciones(db: Base): Promise<Definiciones> {
  const [ajustes, { rows }] = await Promise.all([ajustesDe(db), db.query<Propiedad>(`select ${COLUMNAS} from propiedades order by orden, id`)]);
  return Object.fromEntries((Object.keys(OBJETOS) as Objeto[]).map((o) => [o, { sistema: sistemaDe(o, ajustes), propias: rows.filter((p) => p.objeto === o) }])) as Definiciones;
}

/** Un error para mostrarle tal cual a la persona. */
export class NoValido extends Error {}

// ---- Definiciones ----

const Etiqueta = z.string({ error: "Falta el nombre." }).trim().min(1, "Falta el nombre.").max(80, "El nombre es demasiado largo.");
const Grupo = z.string().trim().max(60, "El grupo es demasiado largo.").transform((g) => g || "Otros datos");
const Opcion = z.object({ valor: z.string().max(60).optional(), etiqueta: z.string().trim().min(1, "Hay una opción sin nombre.").max(80), archivada: z.boolean().optional() });
const Opciones = z.array(Opcion).max(100, "Son demasiadas opciones: el máximo es 100.");
const Nueva = z.object({
  objeto: z.enum(["cliente", "pedido", "producto"]), etiqueta: Etiqueta, nombre: z.string().trim().max(50).optional(),
  tipo: z.enum(Object.keys(TIPOS_PROPIEDAD) as [TipoPropiedad, ...TipoPropiedad[]], { error: "Elegí el tipo." }), grupo: Grupo, opciones: Opciones, obligatoria: z.boolean(),
});
const Edicion = Nueva.pick({ etiqueta: true, grupo: true, opciones: true, obligatoria: true });

const leer = <T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> => {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new NoValido(r.error.issues[0]?.message ?? "Revisá los datos.");
  return r.data;
};

/** El valor interno de cada opción se fija al crearla: cambiarle el nombre no toca lo ya cargado. */
function armarOpciones(tipo: TipoPropiedad, nuevas: z.infer<typeof Opciones>, actuales: OpcionPropiedad[] = []): OpcionPropiedad[] {
  if (!conOpciones(tipo)) return [];
  if (actuales.some((a) => !nuevas.some((n) => n.valor === a.valor))) throw new NoValido("Las opciones cambiaron mientras tanto. Cerrá el panel, volvé a abrirlo y probá de nuevo.");
  const usados = new Set(actuales.map((a) => a.valor));
  const vistos = new Set<string>();
  const opciones = nuevas.map((o) => {
    const nombre = plano(o.etiqueta);
    if (vistos.has(nombre)) throw new NoValido(`La opción "${o.etiqueta}" está repetida.`);
    vistos.add(nombre);
    let valor = actuales.find((a) => a.valor === o.valor)?.valor;
    if (!valor) {
      const raiz = nombreInterno(o.etiqueta) || "opcion";
      valor = raiz;
      for (let n = 2; usados.has(valor); n++) valor = `${raiz}_${n}`;
      usados.add(valor);
    }
    return { valor, etiqueta: o.etiqueta, ...(o.archivada && { archivada: true }) };
  });
  if (!opciones.some((o) => !o.archivada)) throw new NoValido("Agregá al menos una opción.");
  return opciones;
}

export async function crearPropiedad(db: Base, datos: unknown): Promise<string> {
  const d = leer(Nueva, datos);
  const nombre = d.nombre || nombreInterno(d.etiqueta);
  if (!/^[a-z][a-z0-9_]*$/.test(nombre)) throw new NoValido("El nombre interno va en minúsculas, sin espacios ni acentos, y empieza con una letra.");
  if (reservado(d.objeto, nombre)) throw new NoValido(`"${nombre}" ya es una propiedad del sistema. Elegí otro nombre interno.`);
  const { rows } = await db.query<{ id: string }>(
    `insert into propiedades (objeto, nombre, etiqueta, tipo, grupo, opciones, obligatoria, orden)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7, (select coalesce(max(orden), 0) + 1 from (select objeto, orden from propiedades union all select objeto, orden from propiedades_sistema) o where objeto = $1)) on conflict do nothing returning id::text`,
    [d.objeto, nombre, d.etiqueta, d.tipo, d.grupo, JSON.stringify(armarOpciones(d.tipo, d.opciones)), d.obligatoria]);
  if (!rows[0]) throw new NoValido(`Ya hay una propiedad con el nombre interno "${nombre}". Puede estar archivada.`);
  return rows[0].id;
}

/** El nombre interno, el tipo y a qué pertenece no se cambian. */
export async function editarPropiedad(db: Base, id: string, datos: unknown): Promise<void> {
  const d = leer(Edicion, datos);
  const actual = await verPropiedad(db, id);
  if (!actual) throw new NoValido("Esa propiedad ya no existe.");
  // Si alguien cambió las opciones entre la lectura y el guardado, no se pisa.
  const { rows } = await db.query("update propiedades set etiqueta = $2, grupo = $3, opciones = $4::jsonb, obligatoria = $5 where id = $1 and opciones = $6::jsonb returning id",
    [id, d.etiqueta, d.grupo, JSON.stringify(armarOpciones(actual.tipo, d.opciones, actual.opciones)), d.obligatoria, JSON.stringify(actual.opciones)]);
  if (!rows.length) throw new NoValido("Las opciones cambiaron mientras tanto. Probá de nuevo.");
}

export const archivarPropiedad = (db: Base, id: string, archivada: boolean) =>
  db.query("update propiedades set archivada = $2 where id = $1", [id, archivada]);

/** `ids` es la lista completa en el orden nuevo: las del equipo y las del sistema que tienen lugar en la ficha. */
export const ordenarPropiedades = (db: Base, objeto: Objeto, ids: string[]) =>
  db.query(
    `with n as (select id, orden::int as orden from unnest($2::text[]) with ordinality u(id, orden)),
       propias as (update propiedades p set orden = n.orden from n where p.id::text = n.id and p.objeto = $1)
     insert into propiedades_sistema (objeto, nombre, orden) select $1, substr(id, ${ID_SISTEMA.length + 1}), orden from n where id = any($3::text[])
     on conflict (objeto, nombre) do update set orden = excluded.orden`,
    [objeto, ids, DEL_SISTEMA[objeto].filter((p) => p.grupo).map((p) => ID_SISTEMA + p.nombre)]);

const EdicionSistema = Nueva.pick({ etiqueta: true, opciones: true, obligatoria: true }).extend({ grupo: z.string().trim().max(60, "El grupo es demasiado largo.") });
/** Cambia cómo se ve una propiedad que viene con la app. Lo que queda igual que de fábrica no se guarda. */
export async function editarDelSistema(db: Base, objeto: Objeto, nombre: string, datos: unknown): Promise<void> {
  const d = leer(EdicionSistema, datos);
  const p = DEL_SISTEMA[objeto].find((x) => x.nombre === nombre);
  if (!p) throw new NoValido("Esa propiedad no existe.");
  const vistos = new Set<string>();
  for (const o of d.opciones) {
    if (vistos.has(plano(o.etiqueta))) throw new NoValido(`La opción "${o.etiqueta}" está repetida.`);
    vistos.add(plano(o.etiqueta));
  }
  let opciones: Ajuste["opciones"] = null;
  if (p.sugerencias) {
    const lista = d.opciones.map((o) => o.etiqueta);
    if (JSON.stringify(lista) !== JSON.stringify(p.sugerencias)) opciones = lista;
  } else if (p.renombrables) {
    const valores = Object.keys(p.opciones!);
    if (d.opciones.length !== valores.length || d.opciones.some((o) => !o.valor || !valores.includes(o.valor))) throw new NoValido("Estas opciones se pueden renombrar, pero no agregar ni quitar.");
    const distintas = d.opciones.filter((o) => o.etiqueta !== p.opciones![o.valor!]);
    if (distintas.length) opciones = Object.fromEntries(distintas.map((o) => [o.valor!, o.etiqueta]));
  }
  await db.query(
    `insert into propiedades_sistema (objeto, nombre, etiqueta, grupo, obligatoria, opciones) values ($1, $2, $3, $4, $5, $6::jsonb)
     on conflict (objeto, nombre) do update set etiqueta = excluded.etiqueta, grupo = excluded.grupo, obligatoria = excluded.obligatoria, opciones = excluded.opciones`,
    [objeto, nombre, d.etiqueta === p.etiqueta ? null : d.etiqueta, !p.grupo || !d.grupo || d.grupo === p.grupo ? null : d.grupo, Boolean(p.exigible && d.obligatoria), opciones && JSON.stringify(opciones)]);
}
/** Vuelve a como vino con la app. El orden queda. */
export const restaurarDelSistema = (db: Base, objeto: Objeto, nombre: string) =>
  db.query("update propiedades_sistema set etiqueta = null, grupo = null, obligatoria = false, opciones = null where objeto = $1 and nombre = $2", [objeto, nombre]);

// ---- Valores ----

const NUMERO = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,3})?$/;
const comoNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

/** Valida lo que mandó un campo del panel, según el tipo. `yaEstaba` deja conservar una opción archivada que el dato ya tenía. */
export function validar(p: Propiedad, crudo: unknown, yaEstaba?: Valor): Valor | undefined {
  const texto = leer(z.string({ error: `Revisá "${p.etiqueta}".` }).trim().max(8000, `"${p.etiqueta}" es demasiado largo.`), crudo ?? "");
  if (!texto) {
    if (p.obligatoria) throw new NoValido(`"${p.etiqueta}" es obligatorio.`);
    return undefined;
  }
  const antes = Array.isArray(yaEstaba) ? yaEstaba : [yaEstaba];
  const permitidas = p.opciones.filter((o) => !o.archivada || antes.includes(o.valor)).map((o) => o.valor);
  const una = z.string().refine((v) => permitidas.includes(v), `Elegí una opción de la lista en "${p.etiqueta}".`);
  const numero = z.string().regex(NUMERO, `Revisá el número de "${p.etiqueta}": los decimales van con coma, hasta tres.`).transform(comoNumero)
    .pipe(z.number().min(-1e12).max(1e12, `El número de "${p.etiqueta}" es demasiado alto.`));
  const esquemas: Record<TipoPropiedad, z.ZodType<Valor>> = {
    texto: z.string().max(300, `"${p.etiqueta}" es demasiado largo.`),
    largo: z.string().max(4000, `"${p.etiqueta}" es demasiado largo.`),
    numero,
    moneda: z.string().transform((t) => t.replace(/[$\s]/g, "")).pipe(z.string().regex(/^(\d{1,3}(\.\d{3})+|\d+)$/, `"${p.etiqueta}" va en pesos enteros, sin centavos.`)).transform(comoNumero)
      .pipe(z.number().max(2_000_000_000, `El importe de "${p.etiqueta}" es demasiado alto.`)),
    fecha: z.iso.date(`Revisá la fecha de "${p.etiqueta}".`),
    si_no: z.enum(["si", "no"], { error: `Elegí sí o no en "${p.etiqueta}".` }).transform((v) => v === "si"),
    seleccion: una,
    multiple: z.string().transform((t) => [...new Set(t.split(","))]).pipe(z.array(una)),
  };
  return leer(esquemas[p.tipo], texto);
}

/** Lo que se cargó a mano en un formulario: acá sí se exige lo obligatorio. */
export async function validarCarga(db: Base, objeto: Objeto, datos: Record<string, unknown> = {}): Promise<Valores> {
  const valores: Valores = {};
  for (const p of await propiedadesDe(db, objeto)) {
    const v = validar(p, datos[p.nombre]);
    if (v !== undefined) valores[p.nombre] = v;
  }
  return valores;
}

const TABLA = { cliente: "contactos", pedido: "consultas", producto: "productos" } as const;
export async function cambiarValor(db: Base, objeto: Objeto, id: string, nombre: string, crudo: unknown, quien: Quien): Promise<void> {
  const p = (await propiedadesDe(db, objeto)).find((x) => x.nombre === nombre);
  if (!p) throw new NoValido("Esa propiedad ya no está. Recargá la página.");
  const { rows } = await db.query<{ valor: Valor | null }>(`select propiedades -> $2::text as valor from ${TABLA[objeto]} where id = $1`, [id, nombre]);
  const valor = validar(p, crudo, rows[0]?.valor ?? undefined);
  await cambiar(db, TABLA[objeto], "id = $1",
    `propiedades = case when $3::jsonb is null then propiedades - $2::text else propiedades || jsonb_build_object($2::text, $3::jsonb) end${objeto === "pedido" ? ", actualizado = now()" : ""}`,
    [id, nombre, valor === undefined ? null : JSON.stringify(valor)], quien);
}

/** Condición para una consulta. Agrega sus valores a `valores` y devuelve el texto, que empieza con "and". */
export function filtrarPor(propiedades: Propiedad[], filtros: Filtros, columna: string, valores: unknown[]): string {
  const poner = (v: unknown) => `$${valores.push(v)}`;
  return propiedades.map((p) => {
    const f = filtros[p.nombre]?.trim();
    if (!f) return "";
    if (conRango(p.tipo)) {
      const [desde, hasta] = leerRango(f).map((t) => limite(p.tipo, t));
      if (desde === undefined && hasta === undefined) return "";
      const tipo = p.tipo === "fecha" ? "text" : "numeric"; // las fechas AAAA-MM-DD se ordenan bien como texto
      const dato = `(${columna} ->> ${poner(p.nombre)}::text)::${tipo}`;
      return (desde === undefined ? "" : ` and ${dato} >= ${poner(desde)}::${tipo}`) + (hasta === undefined ? "" : ` and ${dato} <= ${poner(hasta)}::${tipo}`);
    }
    const nombre = `${poner(p.nombre)}::text`;
    if (f === VACIO) return ` and not ${columna} ? ${nombre}`;
    if (p.tipo === "si_no") return ` and ${columna} -> ${nombre} = to_jsonb(${poner(f === "si")}::boolean)`;
    if (p.tipo === "seleccion") return ` and ${columna} ->> ${nombre} = ${poner(f)}`;
    if (p.tipo === "multiple") return ` and ${columna} -> ${nombre} ? ${poner(f)}::text`;
    return ` and lower(translate(${columna} ->> ${nombre}, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')) like '%' || ${poner(plano(f).replace(/[\\%_]/g, "\\$&"))} || '%'`;
  }).join("");
}

/** Suma a cada fila de la descarga una columna por propiedad, con el nombre interno de título. */
export function paraDescargar(propiedades: Propiedad[], filas: Record<string, unknown>[]): Record<string, unknown>[] {
  return filas.map(({ propiedades: valores, ...fila }) => ({
    ...fila,
    ...Object.fromEntries(propiedades.map((p) => {
      const v = (valores as Valores)[p.nombre];
      return [p.nombre, v === undefined ? null : typeof v === "number" || p.tipo === "fecha" ? v : valorLegible(p, v)];
    })),
  }));
}
