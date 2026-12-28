// Historial de cambios: qué dato cambió, cómo estaba, cómo quedó, quién lo hizo y desde dónde.
import type { Base } from "./base";

export type Origen = "panel" | "ia" | "web" | "planilla";
export type Quien = { autor: string; origen: Origen };
/** Por dónde entró a la app, dicho como origen del cambio. */
const ENTRADAS = {
  manual: { autor: "Equipo", origen: "panel" }, planilla: { autor: "Planilla", origen: "planilla" },
  whatsapp: { autor: "IA", origen: "ia" }, formulario: { autor: "Formulario web", origen: "web" }, catalogo: { autor: "Catálogo", origen: "web" },
} as const satisfies Record<string, Quien>;
export const quienCarga = (entrada: keyof typeof ENTRADAS, autor?: string): Quien => ({ ...ENTRADAS[entrada], ...(autor && { autor }) });

const DE = { contactos: "contacto_id", consultas: "consulta_id", productos: "producto_id" } as const;
type Tabla = keyof typeof DE;
// Lo que usa la app por dentro. No es un dato que alguien cargue.
const INTERNOS = "{id,creado,actualizado,procesando_hasta,pausado_hasta,derivado_a,aviso_enviado,bsuid}";

/** Una fila con sus propiedades sueltas, para registrar cada una como un dato más. */
const suelta = (fila: string) =>
  `(${fila} - 'propiedades') || coalesce((select jsonb_object_agg('propiedades.' || key, value) from jsonb_each(${fila} -> 'propiedades')), '{}')`;

/**
 * El cambio y su registro, para encabezar un `with`: Postgres corre la instrucción entera o no guarda nada.
 * Deja a mano `antes` (_id, _antes) y `despues` (la fila nueva). `donde` y `poner` los escribe el código, nunca una persona.
 */
export function conRegistro(tabla: Tabla, donde: string, poner: string, valores: unknown[], quien: Quien): [sql: string, valores: unknown[]] {
  const n = valores.length;
  return [
    `antes as (select id as _id, to_jsonb(${tabla}) as _antes from ${tabla} where ${donde} for update),
     despues as (update ${tabla} set ${poner} from antes where ${tabla}.id = antes._id returning ${tabla}.*),
     registro as (insert into cambios (${DE[tabla]}, campo, anterior, nuevo, autor, origen)
       select _id, campo, nullif(d.anterior, 'null'), nullif(d.nuevo, 'null'), $${n + 1}::text, $${n + 2}::text
       from despues join antes on antes._id = despues.id,
         lateral (select campo, a.value as anterior, b.value as nuevo
           from jsonb_each(${suelta("_antes")}) a(campo, value) full join jsonb_each(${suelta("to_jsonb(despues)")}) b(campo, value) using (campo)) d
       where d.nuevo is distinct from d.anterior and campo <> all('${INTERNOS}'::text[]))`,
    [...valores, quien.autor, quien.origen],
  ];
}

/** Cambia una o más filas y devuelve sus id. */
export async function cambiar(db: Base, tabla: Tabla, donde: string, poner: string, valores: unknown[], quien: Quien): Promise<string[]> {
  const [sql, todos] = conRegistro(tabla, donde, poner, valores, quien);
  return (await db.query<{ id: string }>(`with ${sql} select id::text from despues`, todos)).rows.map((r) => r.id);
}

/** Carga una fila y registra el alta. `insertar` va sin `returning`. Devuelve undefined si no entró por estar repetida. */
export async function cargar(db: Base, tabla: Tabla, insertar: string, valores: unknown[], quien: Quien): Promise<string | undefined> {
  const n = valores.length;
  return (await db.query<{ id: string }>(
    `with nueva as (${insertar} returning id),
     registro as (insert into cambios (${DE[tabla]}, campo, autor, origen) select id, 'alta', $${n + 1}::text, $${n + 2}::text from nueva)
     select id::text from nueva`, [...valores, quien.autor, quien.origen])).rows[0]?.id;
}

export const OBJETOS = { cliente: "contacto_id", pedido: "consulta_id", producto: "producto_id" } as const;
export type Objeto = keyof typeof OBJETOS;
export type Cambio = { id: string; campo: string; anterior: unknown; nuevo: unknown; autor: string; origen: Origen; creado: Date };
export const TOPE_CAMBIOS = 300;

/** De lo más nuevo a lo más viejo. Cuando cambia el cliente de un pedido, muestra los nombres. */
export const cambiosDe = async (db: Base, objeto: Objeto, id: string): Promise<Cambio[]> => {
  const valor = (v: string) => `case when campo = 'contacto_id' then coalesce((select to_jsonb(coalesce(nullif(concat_ws(' ', c.nombre, c.apellido), ''), c.nombre_whatsapp, c.telefono, c.email, 'Sin nombre'))
    from contactos c where to_jsonb(c.id) = ${v}), '"Cliente eliminado"') else ${v} end as ${v}`;
  return (await db.query<Cambio>(
    `select id::text, campo, ${valor("anterior")}, ${valor("nuevo")}, autor, origen, creado
     from cambios where ${OBJETOS[objeto]} = $1 order by cambios.id desc limit ${TOPE_CAMBIOS}`, [id])).rows;
};
