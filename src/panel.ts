// Consultas a la base que usa el panel.
import type { Base, Entrega, Tipo } from "./base";
import { cambiar, conRegistro, type Quien } from "./cambios";
import type { Linea } from "./cotizador";
import type { Estado } from "./estados";
import type { Filtros, Propiedad, Valores } from "./propiedades";
import { filtrarPor } from "./propiedades-base";
import { plano } from "./texto";

export type Consulta = {
  id: string; contacto_id: string; contacto: string; telefono: string | null; email: string | null; categoria: string; responsable: string; resumen: string; tipo: Tipo | null; empresa: string | null;
  fecha_evento: string | null; personas: number | null; medio_pago: string | null; detalle: Linea[] | null; total: number | null;
  entrega: Entrega | null; horario: string | null; direccion: string | null; costo_envio: number | null;
  origen: string; estado: Estado; creado: Date; confirmado_por: string | null; confirmado_en: Date | null; propiedades: Valores;
};
const desdeElPanel = (autor: string): Quien => ({ autor, origen: "panel" });
const NOMBRE = "coalesce(nullif(concat_ws(' ', c.nombre, c.apellido), ''), c.nombre_whatsapp, c.telefono, c.email, 'Sin nombre')";
const CONSULTA = `select q.id::text, q.contacto_id::text, ${NOMBRE} as contacto, c.telefono, c.email, q.categoria, q.responsable, q.resumen, coalesce(q.tipo, c.tipo) as tipo, c.empresa,
  q.fecha_evento::text as fecha_evento, q.personas, q.medio_pago, q.detalle, q.total, q.entrega, q.horario, q.direccion, q.costo_envio, q.origen, q.estado, q.creado, q.confirmado_por, q.confirmado_en, q.propiedades
  from consultas q join contactos c on c.id = q.contacto_id`;

const CREADA = "(q.creado at time zone 'America/Argentina/Buenos_Aires')::date";
/** Tablero: lo abierto, más lo cerrado en los últimos 30 días. Con fechas de creación, todo lo de ese período. */
export const tablero = async (db: Base, desde?: string, hasta?: string): Promise<Consulta[]> =>
  (await db.query<Consulta>(
    `${CONSULTA} where ($1::date is null or ${CREADA} >= $1::date) and ($2::date is null or ${CREADA} <= $2::date)
       and ($1::date is not null or $2::date is not null or q.estado not in ('entregada', 'perdida') or q.actualizado > now() - interval '30 days')
     order by q.fecha_evento asc nulls last, q.id desc limit 1000`, [desde ?? null, hasta ?? null])).rows;

export const verConsulta = async (db: Base, id: string): Promise<Consulta | undefined> =>
  (await db.query<Consulta>(`${CONSULTA} where q.id = $1`, [id])).rows[0];

export const consultasDe = async (db: Base, contacto: string): Promise<Consulta[]> =>
  (await db.query<Consulta>(`${CONSULTA} where q.contacto_id = $1 order by q.id desc`, [contacto])).rows;

/** Pasar a "confirmada" registra quién y cuándo. Volver atrás borra esa marca. Devuelve el movimiento, para deshacerlo. */
export const cambiarEstado = async (db: Base, id: string, estado: Estado, usuario: string): Promise<string | undefined> => {
  const [cambio, valores] = conRegistro("consultas", "id = $1 and estado <> $2",
    `estado = $2, actualizado = now(),
       confirmado_por = case when $2 in ('confirmada', 'entregada') then coalesce(confirmado_por, $3) end,
       confirmado_en = case when $2 in ('confirmada', 'entregada') then coalesce(confirmado_en, now()) end`,
    [id, estado, usuario], desdeElPanel(usuario));
  return (await db.query<{ id: string }>(
    `with ${cambio}
     insert into actividad (contacto_id, consulta_id, tipo, autor, texto, previo)
     select contacto_id, id, 'estado', $3, $2, jsonb_build_object('estado', _antes->'estado', 'confirmado_por', _antes->'confirmado_por', 'confirmado_en', _antes->'confirmado_en')
     from despues join antes on _id = id returning id::text`, valores)).rows[0]?.id;
};

/** Vuelve el pedido a como estaba, con su confirmación original. No hace nada si después lo movieron de nuevo. */
export const deshacerMovimiento = async (db: Base, movimiento: string, usuario: string): Promise<boolean> => {
  const [cambio, valores] = conRegistro("consultas", "id = (select consulta_id from m)",
    `estado = (select previo->>'estado' from m), confirmado_por = (select previo->>'confirmado_por' from m),
       confirmado_en = (select (previo->>'confirmado_en')::timestamptz from m), actualizado = now()`,
    [movimiento], desdeElPanel(usuario));
  return (await db.query(
    `with m as (delete from actividad a where a.id = $1 and a.tipo = 'estado'
       and a.id = (select max(id) from actividad where consulta_id = a.consulta_id and tipo = 'estado') returning consulta_id, previo),
     ${cambio} select id from despues`, valores)).rows.length > 0;
};

export const anotar = (db: Base, a: { contacto: string; consulta?: string; tipo: "nota" | "cambio"; autor: string; texto: string }) =>
  db.query("insert into actividad (contacto_id, consulta_id, tipo, autor, texto) values ($1, $2, $3, $4, $5)",
    [a.contacto, a.consulta ?? null, a.tipo, a.autor, a.texto]);

const nombrePedido = "coalesce(nullif(left(resumen, 80), ''), detalle->0->>'nombre', 'sin detalle')";

/** Borra el pedido y deja escrito en la ficha quién lo hizo. */
export const borrarConsulta = (db: Base, id: string, usuario: string) =>
  db.query(
    `with q as (delete from consultas where id = $1 returning contacto_id, resumen, detalle, total)
     insert into actividad (contacto_id, tipo, autor, texto)
     select contacto_id, 'cambio', $2, 'Eliminó el pedido "' || ${nombrePedido} || '"' || coalesce(' de $' || replace(to_char(total, 'FM999,999,999,999'), ',', '.'), '') from q`, [id, usuario]);

/** Asocia el pedido a otro cliente, con su historial. */
export const cambiarCliente = async (db: Base, id: string, contacto: string, usuario: string): Promise<void> => {
  const [cambio, valores] = conRegistro("consultas", "id = $1 and contacto_id <> $2", "contacto_id = $2, actualizado = now()", [id, contacto], desdeElPanel(usuario));
  await db.query(
    `with ${cambio},
     historial as (update actividad a set contacto_id = despues.contacto_id from despues where a.consulta_id = despues.id)
     insert into actividad (contacto_id, consulta_id, tipo, autor, texto)
     select c.id, despues.id, 'cambio', $3, 'Asoció el pedido a ' || ${NOMBRE} from despues join contactos c on c.id = despues.contacto_id`, valores);
};

export type Hecho = { clave: string; tipo: "nota" | "estado" | "cambio" | "pedido" | "alta"; consulta_id: string | null; autor: string | null; texto: string; creado: Date };
/** Todo lo que pasó con un cliente, de lo más nuevo a lo más viejo. */
export const historia = async (db: Base, contacto: string): Promise<Hecho[]> =>
  (await db.query<Hecho>(
    `select * from (
       select 'a' || id as clave, tipo, consulta_id::text, autor, texto, creado from actividad where contacto_id = $1
       union all select 'q' || id, 'pedido', id::text, null, origen, creado from consultas where contacto_id = $1
       -- lo confirmado antes de que existiera el historial
       union all select 'c' || id, 'estado', id::text, confirmado_por, 'confirmada', confirmado_en from consultas q
         where contacto_id = $1 and confirmado_en is not null and not exists (select 1 from actividad where consulta_id = q.id and tipo = 'estado')
       union all select 'c0', 'alta', null, null, origen, creado from contactos where id = $1
     ) h order by creado desc, clave limit 200`, [contacto])).rows;

export type FichaContacto = {
  id: string; nombre: string | null; apellido: string | null; dni: string | null; cuit: string | null; fuente: string | null; nombre_whatsapp: string | null; telefono: string | null; email: string | null; empresa: string | null;
  notas: string | null; tipo: Tipo | null; origen: string; creado: Date; pausado: boolean; propiedades: Valores;
};
export const verFicha = async (db: Base, id: string): Promise<FichaContacto | undefined> =>
  (await db.query<FichaContacto>(
    `select id::text, nombre, apellido, dni, cuit, fuente, nombre_whatsapp, telefono, email, empresa, notas, tipo, origen, creado, propiedades, coalesce(pausado_hasta > now(), false) as pausado
     from contactos where id = $1`, [id])).rows[0];

export type FilaContacto = { id: string; nombre: string; tipo: Tipo | null; telefono: string | null; email: string | null; empresa: string | null; origen: string; fuente: string | null; consultas: number; comprado: number };
export const POR_PAGINA = 50;
export const buscarContactos = async (db: Base, texto: string, origen: string, pagina: number, tipo = "",
  propias: { propiedades: Propiedad[]; filtros: Filtros } = { propiedades: [], filtros: {} }): Promise<FilaContacto[]> => {
  const valores: unknown[] = [plano(texto).replace(/[\\%_]/g, "\\$&"), texto.replace(/\D/g, ""), origen, (pagina - 1) * POR_PAGINA, tipo];
  const extra = filtrarPor(propias.propiedades, propias.filtros, "c.propiedades", valores);
  return (await db.query<FilaContacto>(
    `select c.id::text, ${NOMBRE} as nombre, c.telefono, c.email, c.empresa, c.tipo, c.origen, c.fuente, count(q.id)::int as consultas,
       coalesce(sum(q.total) filter (where q.estado in ('confirmada', 'entregada')), 0)::float8 as comprado
     from contactos c left join consultas q on q.contacto_id = c.id
     where ($1 = '' or lower(translate(concat_ws(' ', c.nombre, c.apellido, c.nombre_whatsapp, c.telefono, c.email, c.empresa), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')) like '%' || $1 || '%'
            or ($2 <> '' and concat_ws(' ', c.telefono, c.dni, c.cuit) like '%' || $2 || '%'))
       and ($3 = '' or c.origen = $3 or lower(c.fuente) = lower($3)) and ($5 = '' or c.tipo = $5)${extra}
     group by c.id order by c.id desc limit ${POR_PAGINA + 1} offset $4::int`, valores)).rows;
};

/** Los orígenes que ya cargó el equipo, para sugerirlos y filtrar. */
export const fuentes = async (db: Base): Promise<string[]> =>
  (await db.query<{ fuente: string }>("select min(fuente) as fuente from contactos where fuente <> '' group by lower(fuente) order by 1 limit 100")).rows.map((f) => f.fuente);

export type Ventas = { mes: string; pedidos: number; vendido: number };
/** Últimos 12 meses, según cuándo se confirmó. */
export const ventasPorMes = async (db: Base): Promise<Ventas[]> =>
  (await db.query<Ventas>(
    `select to_char(confirmado_en at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM') as mes, count(*)::int as pedidos,
       coalesce(sum(total), 0)::float8 as vendido
     from consultas where estado in ('confirmada', 'entregada') and total is not null and confirmado_en > now() - interval '12 months'
     group by 1 order by 1 desc`)).rows;

export type Grupo = { clave: string; pedidos: number; vendido: number };
/** Mismo período, separado por tipo de pedido o por dónde entró. */
export const ventasPor = async (db: Base, campo: "categoria" | "origen" | "tipo"): Promise<Grupo[]> =>
  (await db.query<Grupo>(
    `select ${campo === "tipo" ? "coalesce(q.tipo, c.tipo, 'sin_definir')" : `q.${campo}`} as clave, count(*)::int as pedidos, sum(q.total)::float8 as vendido
     from consultas q join contactos c on c.id = q.contacto_id where estado in ('confirmada', 'entregada') and total is not null and confirmado_en > now() - interval '12 months' group by 1 order by 3 desc`)).rows;

/** De lo que entró en los últimos 30 días, cuánto terminó en venta. */
export const conversion = async (db: Base): Promise<{ entraron: number; confirmadas: number }> =>
  (await db.query<{ entraron: number; confirmadas: number }>(
    `select count(*)::int as entraron, (count(*) filter (where estado in ('confirmada', 'entregada')))::int as confirmadas
     from consultas where creado > now() - interval '30 days'`)).rows[0]!;

export type Vendido = { nombre: string; cantidad: number; vendido: number };
export const masVendidos = async (db: Base): Promise<Vendido[]> =>
  (await db.query<Vendido>(
    `select l->>'nombre' as nombre, sum((l->>'cantidad')::int)::int as cantidad, sum((l->>'subtotal')::numeric)::float8 as vendido
     from consultas, jsonb_array_elements(detalle) l
     where estado in ('confirmada', 'entregada') and confirmado_en > now() - interval '12 months'
     group by 1 order by 3 desc limit 10`)).rows;

export type FilaProducto = {
  id: string; rubro: string; nombre: string; incluye: string | null; personas: number | null; unidad: string | null; lote: number | null;
  efectivo: number | null; transferencia: number | null; hasta: string | null; activo: boolean; orden: number; propiedades: Valores;
};
const PRODUCTO = "select id, rubro, nombre, incluye, personas, unidad, lote, efectivo, transferencia, hasta::text as hasta, activo, orden, propiedades from productos";
export const todosLosProductos = async (db: Base): Promise<FilaProducto[]> =>
  (await db.query<FilaProducto>(`${PRODUCTO} order by activo desc, orden, nombre`)).rows;
export const verProducto = async (db: Base, id: string): Promise<FilaProducto | undefined> =>
  (await db.query<FilaProducto>(`${PRODUCTO} where id = $1`, [id])).rows[0];

export const rubros = async (db: Base): Promise<string[]> =>
  (await db.query<{ nombre: string }>("select nombre from rubros order by orden, nombre")).rows.map((r) => r.nombre);

/** Devuelve false si ya hay uno con ese nombre. */
export const crearRubro = async (db: Base, nombre: string): Promise<boolean> =>
  (await db.query(
    "insert into rubros (nombre) select $1::text where not exists (select 1 from rubros where lower(nombre) = lower($1)) on conflict do nothing returning nombre", [nombre])).rows.length > 0;

/** Los productos lo siguen solos. Devuelve false si ya hay otro con ese nombre. */
export const renombrarRubro = async (db: Base, nombre: string, nuevo: string, usuario: string): Promise<boolean> =>
  (await db.query(
    `with r as (update rubros set nombre = $2 where nombre = $1 and not exists (select 1 from rubros where lower(nombre) = lower($2) and nombre <> $1) returning nombre),
     registro as (insert into cambios (producto_id, campo, anterior, nuevo, autor, origen)
       select id, 'rubro', to_jsonb($1::text), to_jsonb($2::text), $3, 'panel' from productos where rubro = $1 and $1 <> $2 and exists (select 1 from r))
     select nombre from r`, [nombre, nuevo, usuario])).rows.length > 0;

/** Qué hacer con los productos de un rubro que se elimina. `null` si no tiene: si apareció alguno, la base no deja borrarlo. */
export type SusProductos = { pasarA: string } | "eliminar" | null;
export async function borrarRubro(db: Base, nombre: string, productos: SusProductos, usuario: string): Promise<void> {
  if (productos === "eliminar") await db.query("delete from productos where rubro = $1", [nombre]);
  else if (productos) await cambiar(db, "productos", "rubro = $1", "rubro = $2", [nombre, productos.pasarA], desdeElPanel(usuario));
  await db.query("delete from rubros where nombre = $1", [nombre]);
}
