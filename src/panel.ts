// Consultas a la base que usa el panel.
import type { Base, Entrega } from "./base";
import type { Linea } from "./cotizador";

export const ESTADOS = {
  nueva: "Nueva", presupuestada: "Presupuestada", esperando_pago: "Confirmar pago",
  confirmada: "Confirmada", entregada: "Entregada", perdida: "Perdida",
} as const;
export type Estado = keyof typeof ESTADOS;

export type Consulta = {
  id: string; contacto_id: string; contacto: string; telefono: string | null; email: string | null; categoria: string; responsable: string; resumen: string;
  fecha_evento: string | null; personas: number | null; medio_pago: string | null; detalle: Linea[] | null; total: number | null;
  entrega: Entrega | null; horario: string | null; direccion: string | null; costo_envio: number | null;
  origen: string; estado: Estado; creado: Date; confirmado_por: string | null; confirmado_en: Date | null;
};
const NOMBRE = "coalesce(c.nombre, c.nombre_whatsapp, c.telefono, c.email, 'Sin nombre')";
const CONSULTA = `select q.id::text, q.contacto_id::text, ${NOMBRE} as contacto, c.telefono, c.email, q.categoria, q.responsable, q.resumen,
  q.fecha_evento::text as fecha_evento, q.personas, q.medio_pago, q.detalle, q.total, q.entrega, q.horario, q.direccion, q.costo_envio, q.origen, q.estado, q.creado, q.confirmado_por, q.confirmado_en
  from consultas q join contactos c on c.id = q.contacto_id`;

/** Tablero: lo abierto, más lo cerrado en los últimos 30 días. */
export const tablero = async (db: Base, responsable?: string): Promise<Consulta[]> =>
  (await db.query<Consulta>(
    `${CONSULTA} where ($1::text is null or q.responsable = $1)
       and (q.estado not in ('entregada', 'perdida') or q.actualizado > now() - interval '30 days')
     order by q.fecha_evento asc nulls last, q.id desc limit 500`, [responsable ?? null])).rows;

export const verConsulta = async (db: Base, id: string): Promise<Consulta | undefined> =>
  (await db.query<Consulta>(`${CONSULTA} where q.id = $1`, [id])).rows[0];

export const consultasDe = async (db: Base, contacto: string): Promise<Consulta[]> =>
  (await db.query<Consulta>(`${CONSULTA} where q.contacto_id = $1 order by q.id desc`, [contacto])).rows;

/** Pasar a "confirmada" registra quién y cuándo. Volver atrás borra esa marca. */
export const cambiarEstado = (db: Base, id: string, estado: Estado, usuario: string) =>
  db.query(
    `update consultas set estado = $2, actualizado = now(),
       confirmado_por = case when $2 in ('confirmada', 'entregada') then coalesce(confirmado_por, $3) end,
       confirmado_en = case when $2 in ('confirmada', 'entregada') then coalesce(confirmado_en, now()) end
     where id = $1`, [id, estado, usuario]);

export type FichaContacto = {
  id: string; nombre: string | null; nombre_whatsapp: string | null; telefono: string | null; email: string | null; empresa: string | null;
  notas: string | null; origen: string; creado: Date; pausado: boolean;
};
export const verFicha = async (db: Base, id: string): Promise<FichaContacto | undefined> =>
  (await db.query<FichaContacto>(
    `select id::text, nombre, nombre_whatsapp, telefono, email, empresa, notas, origen, creado, coalesce(pausado_hasta > now(), false) as pausado
     from contactos where id = $1`, [id])).rows[0];

export type FilaContacto = { id: string; nombre: string; telefono: string | null; email: string | null; empresa: string | null; origen: string; consultas: number; comprado: number };
export const POR_PAGINA = 50;
export const buscarContactos = async (db: Base, texto: string, origen: string, pagina: number): Promise<FilaContacto[]> =>
  (await db.query<FilaContacto>(
    `select c.id::text, ${NOMBRE} as nombre, c.telefono, c.email, c.empresa, c.origen, count(q.id)::int as consultas,
       coalesce(sum(q.total) filter (where q.estado in ('confirmada', 'entregada')), 0)::float8 as comprado
     from contactos c left join consultas q on q.contacto_id = c.id
     where ($1 = '' or concat_ws(' ', c.nombre, c.nombre_whatsapp, c.telefono, c.email, c.empresa) ilike '%' || $1 || '%'
            or ($2 <> '' and c.telefono like '%' || $2 || '%'))
       and ($3 = '' or c.origen = $3)
     group by c.id order by c.id desc limit ${POR_PAGINA + 1} offset $4::int`,
    [texto, texto.replace(/\D/g, ""), origen, (pagina - 1) * POR_PAGINA])).rows;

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
export const ventasPor = async (db: Base, campo: "categoria" | "origen"): Promise<Grupo[]> =>
  (await db.query<Grupo>(
    `select ${campo} as clave, count(*)::int as pedidos, sum(total)::float8 as vendido from consultas
     where estado in ('confirmada', 'entregada') and total is not null and confirmado_en > now() - interval '12 months' group by 1 order by 3 desc`)).rows;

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
  efectivo: number | null; transferencia: number | null; hasta: string | null; activo: boolean; orden: number;
};
export const todosLosProductos = async (db: Base): Promise<FilaProducto[]> =>
  (await db.query<FilaProducto>(
    "select id, rubro, nombre, incluye, personas, unidad, lote, efectivo, transferencia, hasta::text as hasta, activo, orden from productos order by activo desc, orden, nombre")).rows;
