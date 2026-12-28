import type { Base } from "./base";

// Cambios a una base que ya está en uso. Solo suman columnas o tablas: nunca borran ni pisan datos.
// Al agregar algo, hay que cambiar también la pregunta de `al_dia`, más abajo.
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

alter table contactos add column if not exists apellido text;
alter table contactos add column if not exists dni text;          -- solo números
alter table contactos add column if not exists cuit text;         -- de la empresa, solo números
alter table contactos add column if not exists fuente text;       -- cómo nos conoció; "origen" es por dónde entró a la app

create table if not exists rubros (
  nombre text primary key,
  orden integer not null default 1000
);
insert into rubros (nombre, orden) select rubro, min(orden) from productos group by rubro on conflict do nothing;
do $$ begin
  -- renombrar un rubro renombra el de sus productos, y no se puede borrar mientras tenga alguno
  if not exists (select 1 from pg_constraint where conname = 'productos_rubro') then
    alter table productos add constraint productos_rubro foreign key (rubro) references rubros(nombre) on update cascade;
  end if;
end $$;

create table if not exists cambios (
  id bigint generated always as identity primary key,
  contacto_id bigint references contactos(id) on delete cascade,
  consulta_id bigint references consultas(id) on delete cascade,
  producto_id text references productos(id) on delete cascade,
  campo text not null,           -- la columna que cambió, o 'alta'
  anterior jsonb,
  nuevo jsonb,
  autor text not null,
  origen text not null check (origen in ('panel', 'ia', 'web', 'planilla')),
  creado timestamptz not null default now(),
  check (num_nonnulls(contacto_id, consulta_id, producto_id) = 1)
);
create index if not exists cambios_contacto on cambios (contacto_id, id) where contacto_id is not null;
create index if not exists cambios_consulta on cambios (consulta_id, id) where consulta_id is not null;
create index if not exists cambios_producto on cambios (producto_id, id) where producto_id is not null;

create table if not exists propiedades (
  id bigint generated always as identity primary key,
  objeto text not null check (objeto in ('cliente', 'pedido', 'producto')),
  nombre text not null,          -- interno: es la clave en la columna "propiedades" de cada tabla y no cambia nunca
  etiqueta text not null,
  tipo text not null check (tipo in ('texto', 'largo', 'numero', 'moneda', 'fecha', 'si_no', 'seleccion', 'multiple')),
  grupo text not null,
  opciones jsonb not null default '[]', -- valor, etiqueta y si está archivada
  obligatoria boolean not null default false,
  orden integer not null,
  archivada boolean not null default false,
  creado timestamptz not null default now(),
  unique (objeto, nombre)
);
alter table contactos add column if not exists propiedades jsonb not null default '{}';
alter table consultas add column if not exists propiedades jsonb not null default '{}';
alter table productos add column if not exists propiedades jsonb not null default '{}';

-- lo que un administrador cambió de las propiedades que vienen con la app; vacío es "como viene"
create table if not exists propiedades_sistema (
  objeto text not null check (objeto in ('cliente', 'pedido', 'producto')),
  nombre text not null,
  etiqueta text,
  grupo text,
  orden integer,
  obligatoria boolean not null default false, -- solo en la carga a mano
  opciones jsonb,
  primary key (objeto, nombre)
);

-- quienes ya estaban quedan como administradores; de ahí en más, si no se dice otra cosa, lector
alter table usuarios add column if not exists rol text not null default 'administrador' check (rol in ('administrador', 'data_entry', 'lector'));
alter table usuarios alter column rol set default 'lector';

-- el catálogo se distingue del formulario web
alter table contactos drop constraint if exists contactos_origen_check;
alter table contactos add constraint contactos_origen_check check (origen in ('manual', 'planilla', 'whatsapp', 'formulario', 'catalogo'));
alter table consultas drop constraint if exists consultas_origen_check;
alter table consultas add constraint consultas_origen_check check (origen in ('manual', 'whatsapp', 'formulario', 'catalogo'));
`;

/** Pone al día una base ya creada. Si todavía no hay tablas no hace nada: las crea /preparar. */
export async function actualizarTablas(db: Base): Promise<void> {
  const { rows } = await db.query<{ creada: boolean; al_dia: boolean }>(
    `select to_regclass('contactos') is not null as creada,
       exists (select 1 from pg_attribute where attrelid = to_regclass('usuarios') and attname = 'rol' and not attisdropped)
         and exists (select 1 from pg_constraint where conname = 'consultas_origen_check' and pg_get_constraintdef(oid) like '%catalogo%')
         and to_regclass('propiedades_sistema') is not null as al_dia`);
  if (!rows[0]!.creada || rows[0]!.al_dia) return;
  // Postgres corre todo este texto como una sola transacción. El candado evita que dos servidores lo hagan a la vez.
  await db.query(`select pg_advisory_xact_lock(731001); ${CAMBIOS}`);
}
