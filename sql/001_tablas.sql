create table if not exists contactos (
  id bigint generated always as identity primary key,
  nombre text,
  nombre_whatsapp text,          -- el que muestra su perfil
  telefono text unique,          -- solo números, 549...; puede faltar (número oculto o contacto por mail)
  email text unique,
  empresa text,
  notas text,
  origen text not null check (origen in ('manual', 'planilla', 'whatsapp', 'formulario')),
  id_externo text unique,        -- id en la app actual, para fusionarlas después
  bsuid text unique,             -- id que manda Meta cuando no hay teléfono
  pausado_hasta timestamptz,     -- mientras está pausado contesta una persona
  derivado_a text,
  procesando_hasta timestamptz,  -- candado: una sola respuesta a la vez por contacto
  creado timestamptz not null default now()
);

create table if not exists mensajes (
  id bigint generated always as identity primary key,
  contacto_id bigint not null references contactos(id) on delete cascade,
  wa_id text unique,             -- id de Meta: evita contestar dos veces lo mismo
  rol text not null check (rol in ('cliente', 'ia')),
  texto text not null,
  pendiente boolean not null default false,
  creado timestamptz not null default now()
);
create index if not exists mensajes_contacto on mensajes (contacto_id, id);

create table if not exists consultas (
  id bigint generated always as identity primary key,
  contacto_id bigint not null references contactos(id) on delete cascade,
  categoria text not null,
  responsable text not null,
  resumen text not null,
  fecha_evento date,
  personas integer,
  medio_pago text,
  detalle jsonb,                 -- productos, cantidades y precios al momento del pedido
  total integer,                 -- pesos, sin centavos
  confirmado_por text,           -- siempre una persona, nunca la IA
  confirmado_en timestamptz,
  origen text not null check (origen in ('manual', 'whatsapp', 'formulario')),
  aviso_enviado boolean not null default false,
  estado text not null default 'nueva'
    check (estado in ('nueva', 'presupuestada', 'esperando_pago', 'confirmada', 'entregada', 'perdida')),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists consultas_contacto on consultas (contacto_id);

create table if not exists presupuestos (
  id bigint generated always as identity primary key,
  contacto_id bigint not null references contactos(id) on delete cascade,
  medio_pago text not null,
  detalle jsonb not null,
  total integer not null,
  creado timestamptz not null default now()
);

create table if not exists productos (
  id text primary key,
  nombre text not null,
  incluye text,
  personas integer,
  unidad text,
  lote integer,                  -- si se vende de a 20, es 20 y el precio es por las 20
  efectivo integer,              -- pesos, sin centavos
  transferencia integer,
  hasta date,                    -- último día de vigencia
  activo boolean not null default true,
  orden integer not null default 100
);

alter table consultas add column if not exists entrega text check (entrega in ('retiro', 'envio'));
alter table consultas add column if not exists horario text;      -- "10:00 hs" o "16 a 19 hs"
alter table consultas add column if not exists direccion text;    -- a dónde se envía
alter table consultas add column if not exists costo_envio integer; -- aparte del total

alter table productos add column if not exists rubro text not null default 'Otros';

create table if not exists usuarios (
  id bigint generated always as identity primary key,
  email text not null unique,
  nombre text not null,
  clave text not null,           -- scrypt, nunca la contraseña
  fallos integer not null default 0,
  bloqueado_hasta timestamptz
);

create table if not exists sesiones (
  token text primary key,        -- sha256 del valor de la cookie
  usuario_id bigint not null references usuarios(id) on delete cascade,
  vence timestamptz not null
);
