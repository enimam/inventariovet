-- Compras pendientes en BD + aprobacion con ingreso a stock via registrar_compra

create extension if not exists pgcrypto;

create table if not exists public.compras_pendientes (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  sede_id uuid not null references public.sedes(id),
  usuario_id uuid not null references public.usuarios(id),
  proveedor_id uuid null references public.proveedores(id),
  total numeric(12,2) not null default 0 check (total >= 0),
  estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE', 'APROBADA', 'CANCELADA')),
  aprobado_por uuid null references public.usuarios(id),
  aprobado_en timestamptz null,
  compra_registrada_id uuid null references public.compras(id),
  observacion text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.compras_pendientes_detalle (
  id uuid primary key default gen_random_uuid(),
  compra_pendiente_id uuid not null references public.compras_pendientes(id) on delete cascade,
  producto_id uuid not null references public.productos(id),
  cantidad integer not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null check (precio_unitario >= 0),
  numero_lote text null,
  fecha_vencimiento date null,
  created_at timestamptz not null default now()
);

create index if not exists idx_compras_pendientes_estado_fecha
  on public.compras_pendientes (estado, fecha desc);

create index if not exists idx_compras_pendientes_sede
  on public.compras_pendientes (sede_id);

create index if not exists idx_compras_pendientes_detalle_compra
  on public.compras_pendientes_detalle (compra_pendiente_id);

alter table public.compras_pendientes enable row level security;
alter table public.compras_pendientes_detalle enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'compras_pendientes'
      and policyname = 'Authenticated can manage pending purchases'
  ) then
    create policy "Authenticated can manage pending purchases"
      on public.compras_pendientes
      for all
      to authenticated
      using (true)
      with check (true);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'compras_pendientes_detalle'
      and policyname = 'Authenticated can manage pending purchase details'
  ) then
    create policy "Authenticated can manage pending purchase details"
      on public.compras_pendientes_detalle
      for all
      to authenticated
      using (true)
      with check (true);
  end if;
end
$$;

create or replace function public.crear_compra_pendiente(
  p_sede_id uuid,
  p_usuario_id uuid,
  p_proveedor_id uuid,
  p_total numeric,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_compra_pendiente_id uuid;
  v_item jsonb;
begin
  if p_sede_id is null then
    raise exception 'La sede es obligatoria';
  end if;

  if p_usuario_id is null then
    raise exception 'El usuario es obligatorio';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La compra debe incluir al menos un item';
  end if;

  insert into public.compras_pendientes (
    sede_id,
    usuario_id,
    proveedor_id,
    total,
    estado
  )
  values (
    p_sede_id,
    p_usuario_id,
    p_proveedor_id,
    coalesce(p_total, 0),
    'PENDIENTE'
  )
  returning id into v_compra_pendiente_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.compras_pendientes_detalle (
      compra_pendiente_id,
      producto_id,
      cantidad,
      precio_unitario,
      numero_lote,
      fecha_vencimiento
    )
    values (
      v_compra_pendiente_id,
      (v_item ->> 'producto_id')::uuid,
      coalesce((v_item ->> 'cantidad')::numeric, 0)::integer,
      coalesce((v_item ->> 'precio_unitario')::numeric, 0),
      nullif(v_item ->> 'numero_lote', ''),
      nullif(v_item ->> 'fecha_vencimiento', '')::date
    );
  end loop;

  return v_compra_pendiente_id;
end;
$$;

create or replace function public.actualizar_compra_pendiente(
  p_compra_pendiente_id uuid,
  p_sede_id uuid,
  p_usuario_id uuid,
  p_proveedor_id uuid,
  p_total numeric,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
begin
  if p_compra_pendiente_id is null then
    raise exception 'La compra pendiente es obligatoria';
  end if;

  if p_sede_id is null then
    raise exception 'La sede es obligatoria';
  end if;

  if p_usuario_id is null then
    raise exception 'El usuario es obligatorio';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La compra debe incluir al menos un item';
  end if;

  update public.compras_pendientes
  set sede_id = p_sede_id,
      usuario_id = p_usuario_id,
      proveedor_id = p_proveedor_id,
      total = coalesce(p_total, 0),
      updated_at = now()
  where id = p_compra_pendiente_id
    and estado = 'PENDIENTE';

  if not found then
    raise exception 'La compra pendiente no existe o no se puede editar';
  end if;

  delete from public.compras_pendientes_detalle
  where compra_pendiente_id = p_compra_pendiente_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.compras_pendientes_detalle (
      compra_pendiente_id,
      producto_id,
      cantidad,
      precio_unitario,
      numero_lote,
      fecha_vencimiento
    )
    values (
      p_compra_pendiente_id,
      (v_item ->> 'producto_id')::uuid,
      coalesce((v_item ->> 'cantidad')::numeric, 0)::integer,
      coalesce((v_item ->> 'precio_unitario')::numeric, 0),
      nullif(v_item ->> 'numero_lote', ''),
      nullif(v_item ->> 'fecha_vencimiento', '')::date
    );
  end loop;

  return p_compra_pendiente_id;
end;
$$;

create or replace function public.aprobar_compra_pendiente(
  p_compra_pendiente_id uuid,
  p_usuario_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pendiente public.compras_pendientes%rowtype;
  v_items jsonb;
  v_compra_id uuid;
  v_aprobador uuid;
begin
  select *
  into v_pendiente
  from public.compras_pendientes
  where id = p_compra_pendiente_id
    and estado = 'PENDIENTE'
  for update;

  if not found then
    raise exception 'La compra pendiente no existe o ya fue procesada';
  end if;

  select coalesce(p_usuario_id, v_pendiente.usuario_id)
  into v_aprobador;

  select jsonb_agg(
    jsonb_build_object(
      'producto_id', d.producto_id,
      'cantidad', d.cantidad::integer,
      'precio_unitario', d.precio_unitario,
      'numero_lote', d.numero_lote,
      'fecha_vencimiento', d.fecha_vencimiento
    )
  )
  into v_items
  from public.compras_pendientes_detalle d
  where d.compra_pendiente_id = v_pendiente.id;

  if v_items is null then
    raise exception 'La compra pendiente no tiene items';
  end if;

  perform public.registrar_compra(
    p_sede_id => v_pendiente.sede_id,
    p_usuario_id => v_aprobador,
    p_proveedor_id => v_pendiente.proveedor_id,
    p_total => v_pendiente.total,
    p_items => v_items
  );

  -- Intentar enlazar la compra generada para trazabilidad.
  select c.id
  into v_compra_id
  from public.compras c
  where c.sede_id = v_pendiente.sede_id
    and c.usuario_id = v_aprobador
    and c.total = v_pendiente.total
  order by c.fecha desc
  limit 1;

  update public.compras_pendientes
  set estado = 'APROBADA',
      aprobado_por = v_aprobador,
      aprobado_en = now(),
      compra_registrada_id = v_compra_id,
      updated_at = now()
  where id = v_pendiente.id;

  return v_compra_id;
end;
$$;

grant execute on function public.crear_compra_pendiente(uuid, uuid, uuid, numeric, jsonb) to authenticated;
grant execute on function public.actualizar_compra_pendiente(uuid, uuid, uuid, uuid, numeric, jsonb) to authenticated;
grant execute on function public.aprobar_compra_pendiente(uuid, uuid) to authenticated;
