-- =====================================================================
-- tegu · plan Business (Supabase / Postgres)
-- Correr DESPUÉS de schema.sql: Supabase → SQL Editor → New query → Run.
-- Se puede volver a correr: no borra datos.
--
-- Un negocio tiene un dueño y empleados invitados por correo. Cada
-- empleado entra a tegu con ese correo y queda unido al negocio.
-- Privacidad (RLS):
--   · Solo los miembros ven el negocio, su catálogo, clientes y turnos.
--   · El dueño ve todas las ventas y cobros; cada empleado, solo los suyos.
--   · Catálogo, equipo y anulaciones: solo el dueño.
--   · Las ventas y cobros se registran con funciones que toman el precio
--     y el stock de la base, así nadie puede cambiar montos desde la web.
-- Prueba: el negocio puede cargar datos mientras la cuenta del dueño
-- esté en prueba (45 días) o con plan vigente.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tablas ----------
create table if not exists public.negocios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  rubro text not null default 'OTRO' check (rubro in ('BARBERIA','ROPA','OTRO')),
  ajustes jsonb not null default '{}'::jsonb check (pg_column_size(ajustes) < 16384),
  created_at timestamptz not null default now()
);

create table if not exists public.miembros (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160),
  nombre text not null default '' check (char_length(nombre) <= 60),
  rol text not null default 'EMPLEADO' check (rol in ('DUENO','EMPLEADO')),
  estado text not null default 'INVITADO' check (estado in ('INVITADO','ACTIVO')),
  created_at timestamptz not null default now(),
  unique (negocio_id, email)
);
create index if not exists miembros_user_idx on public.miembros(user_id);
create index if not exists miembros_email_idx on public.miembros(email);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  tipo text not null check (tipo in ('PRODUCTO','SERVICIO')),
  nombre text not null check (char_length(nombre) between 1 and 80),
  categoria text not null default '' check (char_length(categoria) <= 40),
  variante text not null default '' check (char_length(variante) <= 60),
  precio bigint not null check (precio >= 0 and precio <= 1000000000000),
  stock integer check (stock is null or (stock >= 0 and stock <= 1000000)),
  duracion_min integer check (duracion_min is null or duracion_min between 5 and 600),
  activo boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists items_negocio_idx on public.items(negocio_id);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  telefono text not null default '' check (char_length(telefono) <= 30),
  notas text not null default '' check (char_length(notas) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists clientes_negocio_idx on public.clientes(negocio_id);

create table if not exists public.turnos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  inicio timestamptz not null,
  duracion_min integer not null default 30 check (duracion_min between 5 and 600),
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nombre text not null default '' check (char_length(cliente_nombre) <= 80),
  item_id uuid references public.items(id) on delete set null,
  empleado_id uuid references auth.users(id) on delete set null,
  estado text not null default 'RESERVADO' check (estado in ('RESERVADO','ATENDIDO','CANCELADO','NO_VINO')),
  notas text not null default '' check (char_length(notas) <= 300),
  venta_id uuid,
  creado_por uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists turnos_negocio_inicio_idx on public.turnos(negocio_id, inicio);

create table if not exists public.ventas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  fecha timestamptz not null default now(),
  cliente_id uuid references public.clientes(id) on delete set null,
  empleado_id uuid references auth.users(id) on delete set null,
  creado_por uuid references auth.users(id) on delete set null,
  items jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 32768),
  subtotal bigint not null check (subtotal >= 0),
  descuento bigint not null default 0 check (descuento >= 0),
  total bigint not null check (total >= 0),
  metodo text not null check (metodo in ('EFECTIVO','TRANSFERENCIA','TARJETA','QR','FIADO')),
  notas text not null default '' check (char_length(notas) <= 300),
  turno_id uuid references public.turnos(id) on delete set null,
  anulada boolean not null default false
);
create index if not exists ventas_negocio_fecha_idx on public.ventas(negocio_id, fecha);

create table if not exists public.cobros (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  venta_id uuid not null references public.ventas(id) on delete cascade,
  monto bigint not null check (monto > 0 and monto <= 1000000000000),
  metodo text not null check (metodo in ('EFECTIVO','TRANSFERENCIA','TARJETA','QR')),
  fecha timestamptz not null default now(),
  creado_por uuid references auth.users(id) on delete set null
);
create index if not exists cobros_negocio_fecha_idx on public.cobros(negocio_id, fecha);

-- ---------- Ayudas de permisos ----------
-- Rol de quien está conectado en un negocio: 'DUENO', 'EMPLEADO' o null.
create or replace function public.tegu_rol(neg uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.rol from public.miembros m
  where m.negocio_id = neg and m.user_id = auth.uid() and m.estado = 'ACTIVO'
  limit 1;
$$;
-- El negocio puede cargar datos si la cuenta del dueño está en prueba o con plan.
create or replace function public.tegu_neg_activo(neg uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.negocios n join public.profiles p on p.id = n.owner_id
    where n.id = neg
      and (p.trial_ends_at > now() or (p.paid_until is not null and p.paid_until >= current_date))
  );
$$;
revoke all on function public.tegu_rol(uuid) from public;
revoke all on function public.tegu_neg_activo(uuid) from public;
grant execute on function public.tegu_rol(uuid) to authenticated;
grant execute on function public.tegu_neg_activo(uuid) to authenticated;

-- ---------- Privacidad (RLS) ----------
alter table public.negocios enable row level security;
alter table public.miembros enable row level security;
alter table public.items enable row level security;
alter table public.clientes enable row level security;
alter table public.turnos enable row level security;
alter table public.ventas enable row level security;
alter table public.cobros enable row level security;

revoke all on public.negocios, public.miembros, public.items, public.clientes, public.turnos, public.ventas, public.cobros from anon, authenticated;

-- Negocio: lo ven sus miembros; lo cambia o borra el dueño. Se crea con tegu_crear_negocio().
grant select, delete on public.negocios to authenticated;
grant update (nombre, rubro, ajustes) on public.negocios to authenticated;
drop policy if exists "negocio: ver" on public.negocios;
create policy "negocio: ver" on public.negocios for select to authenticated using (public.tegu_rol(id) is not null);
drop policy if exists "negocio: editar" on public.negocios;
create policy "negocio: editar" on public.negocios for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "negocio: borrar" on public.negocios;
create policy "negocio: borrar" on public.negocios for delete to authenticated using (owner_id = auth.uid());

-- Equipo: lo ven los miembros; el dueño invita, renombra y quita empleados. Un empleado puede salir.
grant select, delete on public.miembros to authenticated;
grant insert (negocio_id, email, nombre) on public.miembros to authenticated;
grant update (nombre) on public.miembros to authenticated;
drop policy if exists "equipo: ver" on public.miembros;
create policy "equipo: ver" on public.miembros for select to authenticated using (public.tegu_rol(negocio_id) is not null);
drop policy if exists "equipo: invitar" on public.miembros;
create policy "equipo: invitar" on public.miembros for insert to authenticated
  with check (public.tegu_rol(negocio_id) = 'DUENO' and rol = 'EMPLEADO' and estado = 'INVITADO' and user_id is null and public.tegu_neg_activo(negocio_id));
drop policy if exists "equipo: renombrar" on public.miembros;
create policy "equipo: renombrar" on public.miembros for update to authenticated
  using (public.tegu_rol(negocio_id) = 'DUENO') with check (public.tegu_rol(negocio_id) = 'DUENO');
drop policy if exists "equipo: quitar" on public.miembros;
create policy "equipo: quitar" on public.miembros for delete to authenticated
  using (rol = 'EMPLEADO' and (public.tegu_rol(negocio_id) = 'DUENO' or user_id = auth.uid()));

-- Catálogo: lo ven los miembros; lo cambia el dueño.
grant select, insert, update, delete on public.items to authenticated;
drop policy if exists "catalogo: ver" on public.items;
create policy "catalogo: ver" on public.items for select to authenticated using (public.tegu_rol(negocio_id) is not null);
drop policy if exists "catalogo: crear" on public.items;
create policy "catalogo: crear" on public.items for insert to authenticated with check (public.tegu_rol(negocio_id) = 'DUENO' and public.tegu_neg_activo(negocio_id));
drop policy if exists "catalogo: editar" on public.items;
create policy "catalogo: editar" on public.items for update to authenticated
  using (public.tegu_rol(negocio_id) = 'DUENO' and public.tegu_neg_activo(negocio_id)) with check (public.tegu_rol(negocio_id) = 'DUENO');
drop policy if exists "catalogo: borrar" on public.items;
create policy "catalogo: borrar" on public.items for delete to authenticated using (public.tegu_rol(negocio_id) = 'DUENO');

-- Clientes y turnos: los ven y cargan todos los miembros; borra el dueño.
grant select, insert, update, delete on public.clientes, public.turnos to authenticated;
drop policy if exists "clientes: ver" on public.clientes;
create policy "clientes: ver" on public.clientes for select to authenticated using (public.tegu_rol(negocio_id) is not null);
drop policy if exists "clientes: crear" on public.clientes;
create policy "clientes: crear" on public.clientes for insert to authenticated with check (public.tegu_rol(negocio_id) is not null and public.tegu_neg_activo(negocio_id));
drop policy if exists "clientes: editar" on public.clientes;
create policy "clientes: editar" on public.clientes for update to authenticated
  using (public.tegu_rol(negocio_id) is not null and public.tegu_neg_activo(negocio_id)) with check (public.tegu_rol(negocio_id) is not null);
drop policy if exists "clientes: borrar" on public.clientes;
create policy "clientes: borrar" on public.clientes for delete to authenticated using (public.tegu_rol(negocio_id) = 'DUENO');

drop policy if exists "turnos: ver" on public.turnos;
create policy "turnos: ver" on public.turnos for select to authenticated using (public.tegu_rol(negocio_id) is not null);
drop policy if exists "turnos: crear" on public.turnos;
create policy "turnos: crear" on public.turnos for insert to authenticated
  with check (public.tegu_rol(negocio_id) is not null and public.tegu_neg_activo(negocio_id) and venta_id is null and estado = 'RESERVADO');
drop policy if exists "turnos: editar" on public.turnos;
create policy "turnos: editar" on public.turnos for update to authenticated
  using (public.tegu_rol(negocio_id) is not null and public.tegu_neg_activo(negocio_id)) with check (public.tegu_rol(negocio_id) is not null);
drop policy if exists "turnos: borrar" on public.turnos;
create policy "turnos: borrar" on public.turnos for delete to authenticated using (public.tegu_rol(negocio_id) = 'DUENO');
-- venta_id solo lo pone tegu_vender(); el resto de los campos sí se editan.
revoke update on public.turnos from authenticated;
grant update (inicio, duracion_min, cliente_id, cliente_nombre, item_id, empleado_id, estado, notas) on public.turnos to authenticated;

-- Ventas y cobros: el dueño ve todo; el empleado, lo suyo. Se cargan con funciones.
grant select on public.ventas, public.cobros to authenticated;
drop policy if exists "ventas: ver" on public.ventas;
create policy "ventas: ver" on public.ventas for select to authenticated
  using (public.tegu_rol(negocio_id) = 'DUENO' or (public.tegu_rol(negocio_id) = 'EMPLEADO' and (empleado_id = auth.uid() or creado_por = auth.uid())));
drop policy if exists "cobros: ver" on public.cobros;
create policy "cobros: ver" on public.cobros for select to authenticated
  using (public.tegu_rol(negocio_id) = 'DUENO' or (public.tegu_rol(negocio_id) = 'EMPLEADO' and creado_por = auth.uid()));

-- ---------- Funciones ----------
-- Crear un negocio (máximo 3 por cuenta). Para barbería deja servicios de ejemplo.
create or replace function public.tegu_crear_negocio(p_nombre text, p_rubro text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid; correo text := lower(coalesce(auth.jwt()->>'email','')); quien text;
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  if not public.tegu_activo() then raise exception 'Tu prueba gratis terminó. Activá tu plan para crear un negocio.'; end if;
  p_nombre := btrim(coalesce(p_nombre,''));
  if char_length(p_nombre) not between 1 and 60 then raise exception 'Escribí el nombre del negocio (hasta 60 letras).'; end if;
  if p_rubro not in ('BARBERIA','ROPA','OTRO') then raise exception 'Rubro inválido.'; end if;
  if (select count(*) from public.negocios where owner_id = auth.uid()) >= 3 then raise exception 'Podés tener hasta 3 negocios.'; end if;
  if correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Tu cuenta no tiene un correo válido.'; end if;
  select left(nombre, 60) into quien from public.profiles where id = auth.uid();
  insert into public.negocios (owner_id, nombre, rubro) values (auth.uid(), p_nombre, p_rubro) returning id into nid;
  insert into public.miembros (negocio_id, user_id, email, nombre, rol, estado) values (nid, auth.uid(), correo, coalesce(quien,''), 'DUENO', 'ACTIVO');
  if p_rubro = 'BARBERIA' then
    insert into public.items (negocio_id, tipo, nombre, categoria, precio, duracion_min) values
      (nid, 'SERVICIO', 'Corte', 'Cortes', 50000, 30),
      (nid, 'SERVICIO', 'Barba', 'Barba', 30000, 20),
      (nid, 'SERVICIO', 'Corte y barba', 'Cortes', 70000, 45);
  end if;
  return nid;
end $$;

-- Un empleado invitado queda unido al entrar con el mismo correo.
create or replace function public.tegu_aceptar_invitaciones() returns integer
language plpgsql security definer set search_path = public as $$
declare correo text := lower(coalesce(auth.jwt()->>'email','')); n integer;
begin
  if auth.uid() is null or correo = '' then return 0; end if;
  update public.miembros set user_id = auth.uid(), estado = 'ACTIVO'
   where user_id is null and estado = 'INVITADO' and email = correo;
  get diagnostics n = row_count;
  return n;
end $$;

-- Registrar una venta: precios y stock salen de la base. p_items = [{"id": uuid, "cant": n}, ...]
create or replace function public.tegu_vender(p_negocio uuid, p_items jsonb, p_metodo text, p_cliente uuid default null,
  p_empleado uuid default null, p_descuento bigint default 0, p_notas text default '', p_turno uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare r text := public.tegu_rol(p_negocio); it jsonb; itm public.items%rowtype; cant integer; sub bigint := 0;
  lineas jsonb := '[]'::jsonb; vid uuid; n integer := 0;
begin
  if r is null then raise exception 'No tenés acceso a este negocio.'; end if;
  if not public.tegu_neg_activo(p_negocio) then raise exception 'La prueba gratis de este negocio terminó. El dueño tiene que activar el plan.'; end if;
  if p_metodo not in ('EFECTIVO','TRANSFERENCIA','TARJETA','QR','FIADO') then raise exception 'Forma de pago inválida.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 60 then raise exception 'Agregá entre 1 y 60 ítems.'; end if;
  if r = 'EMPLEADO' or p_empleado is null then p_empleado := auth.uid();
  elsif not exists (select 1 from public.miembros where negocio_id = p_negocio and user_id = p_empleado and estado = 'ACTIVO') then
    raise exception 'Esa persona no es del equipo.';
  end if;
  if p_cliente is not null and not exists (select 1 from public.clientes where id = p_cliente and negocio_id = p_negocio) then
    raise exception 'Cliente inválido.';
  end if;
  if p_metodo = 'FIADO' and p_cliente is null then raise exception 'Para fiar, elegí el cliente.'; end if;
  if p_turno is not null and not exists (select 1 from public.turnos where id = p_turno and negocio_id = p_negocio and estado = 'RESERVADO') then
    raise exception 'Ese turno ya no está reservado.';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    n := n + 1;
    begin cant := (it->>'cant')::integer; exception when others then raise exception 'Cantidad inválida.'; end;
    if cant is null or cant not between 1 and 1000 then raise exception 'Cantidad inválida.'; end if;
    select * into itm from public.items where id = (it->>'id')::uuid and negocio_id = p_negocio and activo for update;
    if not found then raise exception 'Un ítem ya no está en el catálogo. Actualizá la página.'; end if;
    if itm.stock is not null then
      if itm.stock < cant then raise exception 'No hay stock suficiente de % (quedan %).', itm.nombre || case when itm.variante <> '' then ' ' || itm.variante else '' end, itm.stock; end if;
      update public.items set stock = stock - cant, updated_at = now() where id = itm.id;
    end if;
    sub := sub + itm.precio * cant;
    lineas := lineas || jsonb_build_object('id', itm.id, 'nombre', itm.nombre, 'variante', itm.variante, 'tipo', itm.tipo, 'precio', itm.precio, 'cant', cant);
  end loop;
  p_descuento := coalesce(p_descuento, 0);
  if p_descuento < 0 or p_descuento > sub then raise exception 'El descuento no puede superar el total.'; end if;
  insert into public.ventas (negocio_id, cliente_id, empleado_id, creado_por, items, subtotal, descuento, total, metodo, notas, turno_id)
  values (p_negocio, p_cliente, p_empleado, auth.uid(), lineas, sub, p_descuento, sub - p_descuento, p_metodo, left(coalesce(p_notas,''), 300), p_turno)
  returning id into vid;
  if p_turno is not null then
    update public.turnos set estado = 'ATENDIDO', venta_id = vid where id = p_turno;
  end if;
  return vid;
end $$;

-- Cobrar (todo o parte de) una venta fiada.
create or replace function public.tegu_cobrar(p_venta uuid, p_monto bigint, p_metodo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.ventas%rowtype; pagado bigint; cid uuid;
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or public.tegu_rol(v.negocio_id) is null then raise exception 'Venta no encontrada.'; end if;
  if not public.tegu_neg_activo(v.negocio_id) then raise exception 'La prueba gratis de este negocio terminó.'; end if;
  if v.anulada or v.metodo <> 'FIADO' then raise exception 'Esa venta no tiene saldo pendiente.'; end if;
  if p_metodo not in ('EFECTIVO','TRANSFERENCIA','TARJETA','QR') then raise exception 'Forma de pago inválida.'; end if;
  select coalesce(sum(monto),0) into pagado from public.cobros where venta_id = p_venta;
  if p_monto is null or p_monto <= 0 or p_monto > v.total - pagado then raise exception 'El monto tiene que ser entre 1 y %.', v.total - pagado; end if;
  insert into public.cobros (negocio_id, venta_id, monto, metodo, creado_por) values (v.negocio_id, p_venta, p_monto, p_metodo, auth.uid()) returning id into cid;
  return cid;
end $$;

-- Anular una venta (solo el dueño): devuelve el stock y borra sus cobros.
create or replace function public.tegu_anular_venta(p_venta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.ventas%rowtype; it jsonb;
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or public.tegu_rol(v.negocio_id) is distinct from 'DUENO' then raise exception 'Solo el dueño puede anular ventas.'; end if;
  if v.anulada then return; end if;
  for it in select * from jsonb_array_elements(v.items) loop
    update public.items set stock = stock + (it->>'cant')::integer, updated_at = now()
     where id = (it->>'id')::uuid and negocio_id = v.negocio_id and stock is not null;
  end loop;
  delete from public.cobros where venta_id = p_venta;
  update public.ventas set anulada = true where id = p_venta;
  if v.turno_id is not null then update public.turnos set estado = 'RESERVADO', venta_id = null where id = v.turno_id and venta_id = p_venta; end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['tegu_crear_negocio(text,text)','tegu_aceptar_invitaciones()',
    'tegu_vender(uuid,jsonb,text,uuid,uuid,bigint,text,uuid)','tegu_cobrar(uuid,bigint,text)','tegu_anular_venta(uuid)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
