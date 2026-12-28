import type { Base } from "./base";

// Cambios a una base que ya está en uso. Solo suman columnas o tablas: nunca borran ni pisan datos.
const CAMBIOS = `
alter table contactos add column if not exists tipo text check (tipo in ('particular', 'empresa'));
alter table consultas add column if not exists tipo text check (tipo in ('particular', 'empresa')); -- vacío: el del cliente

create table if not exists actividad (
  id bigint generated always as identity primary key,
  contacto_id bigint not null references contactos(id) on delete cascade,
  consulta_id bigint references consultas(id) on delete set null,
  tipo text not null check (tipo in ('nota', 'estado', 'cambio')),
  autor text not null,
  texto text not null,
  previo jsonb,                  -- cómo estaba el pedido antes de moverlo, para deshacer
  creado timestamptz not null default now()
);
create index if not exists actividad_contacto on actividad (contacto_id, id);
`;

/** Pone al día una base ya creada. Si todavía no hay tablas no hace nada: las crea /preparar. */
export async function actualizarTablas(db: Base): Promise<void> {
  const { rows } = await db.query<{ creada: boolean; al_dia: boolean }>(
    "select to_regclass('contactos') is not null as creada, to_regclass('actividad') is not null as al_dia");
  if (!rows[0]!.creada || rows[0]!.al_dia) return;
  // Postgres corre todo este texto como una sola transacción. El candado evita que dos servidores lo hagan a la vez.
  await db.query(`select pg_advisory_xact_lock(731001); ${CAMBIOS}`);
}
