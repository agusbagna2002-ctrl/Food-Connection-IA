import { cambiar, cargar, quienCarga } from "./cambios";
import type { Linea } from "./cotizador";
import { type Anuncio, fuenteDe, notaDeAnuncio } from "./fuentes";
import type { Valores } from "./propiedades";

export type Consulta = <T = Record<string, unknown>>(sql: string, valores?: unknown[]) => Promise<{ rows: T[] }>;
export type Base = { query: Consulta };

export type Contacto = {
  id: string; telefono: string | null; bsuid: string | null; nombre: string | null;
  pausado: boolean; derivado_a: string | null;
  cargados: string[]; // lo que ya está en la ficha, para que la IA no lo pida de nuevo
};
export type Entrante = { waId: string; telefono?: string; bsuid?: string; nombre?: string; texto: string; anuncio?: Anuncio };

const CAMPOS = "id::text, telefono, bsuid, coalesce(nullif(concat_ws(' ', nombre, apellido), ''), nombre_whatsapp) as nombre, coalesce(pausado_hasta > now(), false) as pausado, derivado_a, " +
  "array_remove(array[case when nombre <> '' then 'nombre' end, case when email <> '' then 'mail' end, case when empresa <> '' then 'empresa' end], null) as cargados";

export const verContacto = async (db: Base, id: string): Promise<Contacto> =>
  (await db.query<Contacto>(`select ${CAMPOS} from contactos where id = $1`, [id])).rows[0]!;

/** Los datos que trae el propio mensaje, antes de que la IA lea nada. */
const WHATSAPP = quienCarga("whatsapp", "WhatsApp");

async function buscarOCrear(db: Base, m: Entrante): Promise<string> {
  const buscar = () => db.query<{ id: string }>(
    "select id::text from contactos where bsuid = $1 or telefono = $2 order by (bsuid = $1) desc nulls last limit 1",
    [m.bsuid ?? null, m.telefono ?? null]);
  const id = (await buscar()).rows[0]?.id ?? (await cargar(db, "contactos",
    "insert into contactos (telefono, bsuid, nombre_whatsapp, origen) values ($1, $2, $3, 'whatsapp') on conflict do nothing",
    [m.telefono ?? null, m.bsuid ?? null, m.nombre ?? null], WHATSAPP)) ?? (await buscar()).rows[0]!.id;
  // Completa lo que faltaba, sin pisar un dato que ya es de otra ficha.
  await cambiar(db, "contactos", "id = $1",
    `nombre_whatsapp = coalesce($2, nombre_whatsapp),
       telefono = coalesce(telefono, case when not exists (select 1 from contactos where telefono = $3) then $3 end),
       bsuid = coalesce(bsuid, case when not exists (select 1 from contactos where bsuid = $4) then $4 end)`,
    [id, m.nombre ?? null, m.telefono ?? null, m.bsuid ?? null], WHATSAPP);
  return id;
}

/** Guarda el mensaje. Devuelve el contacto, o undefined si Meta lo mandó repetido. */
export async function guardarEntrante(db: Base, m: Entrante): Promise<string | undefined> {
  const contacto = await buscarOCrear(db, m);
  const { rows } = await db.query(
    "insert into mensajes (contacto_id, wa_id, rol, texto, pendiente) values ($1, $2, 'cliente', $3, true) on conflict (wa_id) do nothing returning id",
    [contacto, m.waId, m.texto]);
  if (!rows.length) return undefined;
  if (m.anuncio) {
    await db.query("insert into actividad (contacto_id, tipo, autor, texto) values ($1, 'nota', 'WhatsApp', $2)", [contacto, notaDeAnuncio(m.anuncio)]);
  }
  const fuente = fuenteDe(m.texto, m.anuncio);
  if (fuente) {
    // Solo cuenta el primer mensaje de alguien nuevo: quien ya estaba en la base pudo llegar por otro lado. Nunca pisa lo cargado.
    await cambiar(db, "contactos",
      "id = $1 and fuente is null and origen = 'whatsapp' and (select count(*) from mensajes where contacto_id = $1) = 1", "fuente = $2", [contacto, fuente], WHATSAPP);
  }
  return contacto;
}

export const tomarTurno = async (db: Base, id: string): Promise<boolean> =>
  (await db.query(
    "update contactos set procesando_hasta = now() + interval '3 minutes' where id = $1 and (procesando_hasta is null or procesando_hasta < now()) returning id",
    [id])).rows.length > 0;

export const soltarTurno = (db: Base, id: string) =>
  db.query("update contactos set procesando_hasta = null where id = $1", [id]);

export const pendientes = async (db: Base, id: string): Promise<{ id: string; texto: string }[]> =>
  (await db.query<{ id: string; texto: string }>(
    "select id::text, texto from mensajes where contacto_id = $1 and pendiente order by id", [id])).rows;

export const marcarAtendidos = (db: Base, ids: string[]) =>
  db.query("update mensajes set pendiente = false where id = any($1::bigint[])", [ids]);

export const historial = async (db: Base, id: string): Promise<{ rol: "cliente" | "ia"; texto: string; creado: Date }[]> =>
  (await db.query<{ rol: "cliente" | "ia"; texto: string; creado: Date }>(
    `select rol, texto, creado from (select id, rol, texto, creado from mensajes
       where contacto_id = $1 and creado > now() - interval '14 days' order by id desc limit 30) m order by id`, [id])).rows;

export const guardarRespuesta = (db: Base, id: string, texto: string, waId: string | undefined) =>
  db.query("insert into mensajes (contacto_id, wa_id, rol, texto) values ($1, $2, 'ia', $3)", [id, waId ?? null, texto]);

export const respuestasDelDia = async (db: Base, id: string): Promise<number> =>
  (await db.query<{ n: number }>(
    "select count(*)::int as n from mensajes where contacto_id = $1 and rol = 'ia' and creado > now() - interval '1 day'", [id])).rows[0]!.n;

export type NuevaConsulta = {
  contacto: string; categoria: string; responsable: string; resumen: string; origen: "manual" | "whatsapp" | "formulario" | "catalogo";
  fecha_evento?: string | null; personas?: number | null; total?: number | null; pedido?: Pedido;
  tipo?: Tipo | null; entrega?: Entrega | null; horario?: string | null; direccion?: string | null; costo_envio?: number | null;
  /** Un pedido web ya viene completo: entra aparte aunque el cliente tenga otro abierto. */
  aparte?: boolean;
  propiedades?: Valores;
  /** Quién lo cargó, si fue una persona. */
  autor?: string;
};
export type Tipo = "particular" | "empresa";
export type Entrega = "retiro" | "envio";
export type Pedido = { medio_pago: string; detalle: Linea[]; total: number };

export const pausarIA = (db: Base, contacto: string, horas: number, categoria: string) =>
  db.query("update contactos set pausado_hasta = now() + make_interval(hours => $2::int), derivado_a = $3 where id = $1", [contacto, horas, categoria]);

/**
 * Con total arranca en "presupuestada" y sin total en "nueva", la cargue quien la cargue.
 * Si ya hay una del mismo tema que nadie movió de etapa, la actualiza en vez de duplicarla en el tablero.
 */
export async function crearConsulta(db: Base, c: NuevaConsulta): Promise<string> {
  const { pedido } = c;
  const quien = quienCarga(c.origen, c.autor);
  if (c.categoria === "comprobante_o_pago") {
    // Avisó que pagó: el pedido abierto queda esperando que una persona lo confirme.
    const [abierto] = await cambiar(db, "consultas",
      `id = (select id from consultas where contacto_id = $1 and estado in ('nueva', 'presupuestada', 'esperando_pago')
             order by (total is not null) desc, id desc limit 1)`,
      "estado = 'esperando_pago', resumen = left(resumen || E'\\n' || $2::text, 4000), propiedades = propiedades || $3::jsonb, actualizado = now()",
      [c.contacto, c.resumen, JSON.stringify(c.propiedades ?? {})], quien);
    if (abierto) return abierto;
  }
  const datos = [
    c.contacto, c.categoria, c.resumen, c.fecha_evento ?? null, c.personas ?? null, pedido?.total ?? c.total ?? null,
    pedido?.medio_pago ?? null, pedido ? JSON.stringify(pedido.detalle) : null,
    c.entrega ?? null, c.horario || null, c.direccion || null, c.costo_envio ?? null, c.tipo ?? null,
  ];
  if (c.origen !== "manual" && !c.aparte) {
    const [abierto] = await cambiar(db, "consultas",
      `id = (select id from consultas where contacto_id = $1 and categoria = $2
         and (estado = 'nueva' or estado = 'presupuestada' and not exists (select 1 from actividad where consulta_id = consultas.id and tipo = 'estado')) order by id desc limit 1)`,
      `resumen = left(resumen || E'\\n' || $3::text, 4000), fecha_evento = coalesce($4::date, fecha_evento),
         personas = coalesce($5::int, personas), total = coalesce($6::int, total), medio_pago = coalesce($7, medio_pago),
         detalle = coalesce($8::jsonb, detalle), entrega = coalesce($9, entrega), horario = coalesce($10, horario),
         direccion = coalesce($11, direccion), costo_envio = coalesce($12::int, costo_envio), tipo = coalesce($13, tipo), actualizado = now(),
         estado = case when coalesce($6::int, total) > 0 then 'presupuestada' else estado end`, datos, quien);
    if (abierto) return abierto;
  }
  return (await cargar(db, "consultas",
    `insert into consultas (contacto_id, categoria, resumen, fecha_evento, personas, total, medio_pago, detalle, entrega, horario, direccion, costo_envio, tipo, responsable, origen, propiedades, estado)
     values ($1, $2, $3, $4::date, $5::int, $6::int, $7, $8::jsonb, $9, $10, $11, $12::int, $13, $14, $15, $16::jsonb, case when $6::int > 0 then 'presupuestada' else 'nueva' end)`,
    [...datos, c.responsable, c.origen, JSON.stringify(c.propiedades ?? {})], quien))!;
}

/** Completa la ficha con lo que dijo el cliente, sin pisar lo que ya está cargado. */
export const completarDatos = (db: Base, id: string, d: { nombre?: string; apellido?: string; email?: string; empresa?: string; origen?: string }) =>
  cambiar(db, "contactos", "id = $1",
    `nombre = coalesce(nombre, $2), empresa = coalesce(empresa, $4), fuente = coalesce(fuente, $6),
       -- si el nombre cargado ya trae el apellido, no se repite
       apellido = coalesce(apellido, case when strpos(lower(coalesce(nombre, '')), lower($5::text)) = 0 then $5 end),
       email = coalesce(email, case when not exists (select 1 from contactos where email = lower($3)) then lower($3) end)`,
    [id, d.nombre?.trim() || null, d.email?.trim() || null, d.empresa?.trim() || null, d.apellido?.trim() || null, d.origen ?? null], quienCarga("whatsapp"));

/** Último presupuesto que la IA le pasó en las últimas 24 horas. */
export const ultimoPresupuesto = async (db: Base, contacto: string): Promise<Pedido | undefined> =>
  (await db.query<Pedido>(
    "select medio_pago, detalle, total from presupuestos where contacto_id = $1 and creado > now() - interval '1 day' order by id desc limit 1",
    [contacto])).rows[0];

export const marcarAvisada = (db: Base, id: string) =>
  db.query("update consultas set aviso_enviado = true where id = $1", [id]);

export const guardarPresupuesto = (db: Base, contacto: string, medio: string, detalle: unknown, total: number) =>
  db.query("insert into presupuestos (contacto_id, medio_pago, detalle, total) values ($1, $2, $3::jsonb, $4)",
    [contacto, medio, JSON.stringify(detalle), total]);
