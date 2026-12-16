-- =====================================================================
-- tegu · base de datos (Supabase / Postgres)
-- Pegá todo esto en Supabase → SQL Editor → New query → Run.
-- Se puede volver a correr: no borra datos.
--
-- Privacidad: cada fila tiene user_id y las políticas (RLS) solo dejan
-- leer y escribir lo propio. Ni otro usuario ni la clave pública de la
-- web pueden ver datos ajenos.
-- Prueba: 45 días desde el registro. Después, solo lectura hasta que
-- se active un plan (paid_until), que solo cambia el administrador.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Perfil ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 80),
  settings jsonb not null default '{}'::jsonb check (pg_column_size(settings) < 65536),
  trial_ends_at timestamptz not null default (now() + interval '45 days'),
  paid_until date,
  plan text check (plan in ('MENSUAL','3M','7M','12M','REGALO')),
  inbound_token text not null unique default encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);

-- La cuenta puede escribir si está en prueba o con plan vigente.
create or replace function public.tegu_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (p.trial_ends_at > now() or (p.paid_until is not null and p.paid_until >= current_date))
  );
$$;
revoke all on function public.tegu_activo() from public;
grant execute on function public.tegu_activo() to authenticated;

-- Perfil automático al registrarse
create or replace function public.tegu_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nombre)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists tegu_on_auth_user_created on auth.users;
create trigger tegu_on_auth_user_created after insert on auth.users
  for each row execute function public.tegu_nuevo_usuario();

-- ---------- Datos ----------
create table if not exists public.movimientos (
  id text primary key check (id ~ '^WEB_[A-Za-z0-9_-]{15,100}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tipo text not null check (char_length(tipo) between 1 and 40),
  categoria text not null check (char_length(categoria) between 1 and 60),
  monto bigint not null check (monto > 0 and monto <= 1000000000000),
  cuenta text not null check (char_length(cuenta) between 1 and 60),
  metodo text not null check (char_length(metodo) between 1 and 30),
  etiqueta text not null default '' check (char_length(etiqueta) <= 500),
  detalle text not null default '' check (char_length(detalle) <= 500),
  deuda text not null default '' check (char_length(deuda) <= 120),
  tarjeta text not null default '' check (char_length(tarjeta) <= 120),
  fijo text not null default '' check (char_length(fijo) <= 120),
  origen text not null default 'WEB' check (origen in ('WEB','GMAIL','NFC','SMS','COMPROBANTE','EXTRACTO')),
  created_at timestamptz not null default now()
);
create index if not exists movimientos_user_fecha on public.movimientos (user_id, fecha);

create table if not exists public.pendientes (
  id text primary key default ('PEN_' || encode(gen_random_bytes(12), 'hex')) check (id ~ '^PEN_[A-Za-z0-9_-]{4,120}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recibido timestamptz not null default now(),
  monto bigint check (monto is null or (monto > 0 and monto <= 1000000000000)),
  comercio text not null default '' check (char_length(comercio) <= 200),
  tipo text not null default 'GASTO' check (char_length(tipo) <= 40),
  categoria text not null default '' check (char_length(categoria) <= 60),
  cuenta text not null default '' check (char_length(cuenta) <= 60),
  metodo text not null default 'DEBITO' check (char_length(metodo) <= 30),
  tarjeta text not null default '' check (char_length(tarjeta) <= 120),
  asunto text not null default '' check (char_length(asunto) <= 300),
  fragmento text not null default '' check (char_length(fragmento) <= 1000),
  moneda text not null default 'PYG' check (moneda in ('PYG','USD','BRL','ARS','EUR')),
  origen text not null default 'GMAIL' check (origen in ('GMAIL','NFC','SMS','COMPROBANTE','EXTRACTO')),
  estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','CONFIRMADO','DESCARTADO')),
  movimiento_id text
);
create index if not exists pendientes_user_estado on public.pendientes (user_id, estado);

create table if not exists public.acuerdos (
  id text primary key check (id ~ '^(CUO|DEU)_[A-Za-z0-9_-]{4,120}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hoja text not null check (hoja in ('CUOTAS','DEUDAS')),
  tipo text not null check (tipo in ('PRESTAMO','COMPRA EN CUOTAS','DEUDA')),
  entidad text not null check (char_length(entidad) between 1 and 200),
  fecha date not null,
  capital bigint not null check (capital > 0),
  cantidad int not null check (cantidad between 1 and 360),
  primera bigint not null check (primera > 0),
  regular bigint not null check (regular >= 0),
  total bigint not null check (total >= capital),
  primer_pago date not null,
  ultima bigint not null check (ultima >= 0),
  notas text not null default '' check (char_length(notas) <= 500),
  cuenta text not null default '',
  metodo text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.limites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mes text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  categoria text not null check (char_length(categoria) between 1 and 60),
  limite bigint not null check (limite >= 0 and limite <= 1000000000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, mes, categoria)
);

-- Tarjetas, activos, gastos fijos y facturas: un documento por fila.
create table if not exists public.tarjetas (
  id text primary key check (id ~ '^TC_[A-Za-z0-9_-]{1,100}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 16384),
  updated_at timestamptz not null default now()
);
create table if not exists public.activos (
  id text primary key check (id ~ '^ACT_[A-Za-z0-9_-]{4,120}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 16384),
  updated_at timestamptz not null default now()
);
create table if not exists public.fijos (
  id text primary key check (id ~ '^FIJ_[A-Za-z0-9_-]{4,120}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 16384),
  updated_at timestamptz not null default now()
);
create table if not exists public.facturas (
  id text primary key check (id ~ '^FAC_[A-Za-z0-9_-]{4,120}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 16384),
  archivo text not null default '' check (char_length(archivo) <= 300),
  updated_at timestamptz not null default now()
);

-- ---------- Privacidad (RLS) ----------
alter table public.profiles enable row level security;
drop policy if exists "perfil propio: leer" on public.profiles;
create policy "perfil propio: leer" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "perfil propio: editar" on public.profiles;
create policy "perfil propio: editar" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- El usuario solo puede cambiar su nombre y sus ajustes; la prueba y el plan no.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (nombre, settings) on public.profiles to authenticated;

do $$
declare t text;
begin
  foreach t in array array['movimientos','pendientes','acuerdos','limites','tarjetas','activos','fijos','facturas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "propio: leer" on public.%I', t);
    execute format('create policy "propio: leer" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('drop policy if exists "propio: crear" on public.%I', t);
    execute format('create policy "propio: crear" on public.%I for insert to authenticated with check (user_id = auth.uid() and public.tegu_activo())', t);
    execute format('drop policy if exists "propio: editar" on public.%I', t);
    execute format('create policy "propio: editar" on public.%I for update to authenticated using (user_id = auth.uid() and public.tegu_activo()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "propio: borrar" on public.%I', t);
    execute format('create policy "propio: borrar" on public.%I for delete to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- Comprobantes y fotos de facturas (privado) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 8388608, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "comprobantes propios: leer" on storage.objects;
create policy "comprobantes propios: leer" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "comprobantes propios: subir" on storage.objects;
create policy "comprobantes propios: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = auth.uid()::text and public.tegu_activo());
drop policy if exists "comprobantes propios: borrar" on storage.objects;
create policy "comprobantes propios: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Borrar mi cuenta ----------
-- La app borra primero sus archivos y después llama a esta función:
-- se elimina el usuario y, en cascada, todos sus datos.
create or replace function public.borrar_mi_cuenta() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.borrar_mi_cuenta() from public;
grant execute on function public.borrar_mi_cuenta() to authenticated;
