// Trae de la base lo que necesitan los tableros. Las cuentas se hacen en metricas.ts.
import type { Base } from "./base";
import { hoyEnArgentina } from "./catalogo";
import { leerFiltros, leerPeriodo, leerTramo, operacion, periodoAnterior, ventas, type Paso, type Pedido } from "./metricas";
import { CONSULTA } from "./panel";
import { delSistema } from "./propiedades-base";
import { textosDe } from "./sistema";

const textos = async (db: Base) => textosDe(await delSistema(db, "pedido"));
type Direccion = Pick<URLSearchParams, "get">;
const EN_DIA = (campo: string) => `(${campo} at time zone 'America/Argentina/Buenos_Aires')::date`;
const pedidos = async (db: Base, donde: string, valores: unknown[]): Promise<Pedido[]> =>
  (await db.query<Pedido>(
    `select p.*, ${EN_DIA("p.creado")}::text as creado_dia, ${EN_DIA("p.confirmado_en")}::text as confirmado_dia
     from (${CONSULTA}) p where ${donde} order by p.id::bigint desc`, valores)).rows;

/** Los pasos a mano salen de `actividad`, que ya no tiene los que se deshicieron. Los automáticos, del historial de cambios. */
async function pasosDe(db: Base, ids: string[]): Promise<Map<string, Paso[]>> {
  const { rows } = await db.query<Paso & { id: string }>(
    `select * from (
       select consulta_id::text as id, previo->>'estado' as de, texto as a, creado as cuando, id as orden from actividad where tipo = 'estado' and consulta_id = any($1::bigint[])
       union all select consulta_id::text, anterior #>> '{}', nuevo #>> '{}', creado, id from cambios where campo = 'estado' and origen <> 'panel' and consulta_id = any($1::bigint[])
     ) p order by cuando, orden`, [ids]);
  const r = new Map<string, Paso[]>();
  for (const { id, de, a, cuando } of rows) r.set(id, [...(r.get(id) ?? []), { de, a, cuando }]);
  return r;
}

export async function leerVentas(db: Base, q: Direccion, hoy = hoyEnArgentina()) {
  const periodo = leerPeriodo(q, hoy);
  const todos = await pedidos(db,
    `(p.estado in ('confirmada', 'entregada') and ${EN_DIA("p.confirmado_en")} between $1::date and $3::date) or ${EN_DIA("p.creado")} between $2::date and $3::date`,
    [periodoAnterior(periodo).desde, periodo.desde, periodo.hasta]);
  const pasos = await pasosDe(db, todos.filter((p) => p.creado_dia >= periodo.desde).map((p) => p.id));
  return ventas(todos, pasos, periodo, leerFiltros(q), await textos(db));
}

export async function leerOperacion(db: Base, q: Direccion, hoy = hoyEnArgentina()) {
  const todos = await pedidos(db, "p.estado in ('nueva', 'presupuestada', 'esperando_pago', 'confirmada') or p.estado = 'entregada' and p.fecha_evento >= $1", [hoy]);
  return operacion(todos, hoy, leerTramo(q), leerFiltros(q), await textos(db));
}
