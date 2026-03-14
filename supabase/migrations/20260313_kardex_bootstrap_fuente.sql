-- Bootstrap de fuente canonica de Kardex (movimientos_inventario)
-- Uso:
-- select * from public.kardex_bootstrap_movimientos(true);  -- solo si esta vacia
-- select * from public.kardex_bootstrap_movimientos(false); -- forzar backfill idempotente

create extension if not exists pgcrypto;

create table if not exists public.movimientos_inventario (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  tipo_movimiento text not null,
  producto_id uuid null,
  sede_id uuid null,
  cantidad numeric(12,2) not null,
  motivo text null,
  usuario_id uuid null,
  origen_tipo text null,
  origen_detalle_id text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_mov_inv_producto_fecha
  on public.movimientos_inventario (producto_id, fecha desc);

create index if not exists idx_mov_inv_sede_fecha
  on public.movimientos_inventario (sede_id, fecha desc);

create unique index if not exists idx_mov_inv_origen_unique
  on public.movimientos_inventario (origen_tipo, origen_detalle_id)
  where origen_tipo is not null and origen_detalle_id is not null;

alter table public.movimientos_inventario enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'movimientos_inventario'
      and policyname = 'Authenticated can manage movimientos inventario'
  ) then
    create policy "Authenticated can manage movimientos inventario"
      on public.movimientos_inventario
      for all
      to authenticated
      using (true)
      with check (true);
  end if;
end
$$;

create or replace function public.kardex_bootstrap_movimientos(
  p_only_if_empty boolean default true
)
returns table(
  inserted_compras bigint,
  inserted_ventas bigint,
  total_inserted bigint,
  note text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing bigint := 0;
  v_ins_comp bigint := 0;
  v_ins_vent bigint := 0;
  v_sql text;

  v_det_comp text;
  v_fk_comp text;
  v_prod_comp text;
  v_qty_comp text;
  v_sede_comp_col text;
  v_user_comp_col text;
  v_fecha_comp_col text;

  v_det_vent text;
  v_fk_vent text;
  v_prod_vent text;
  v_qty_vent text;
  v_sede_vent_col text;
  v_user_vent_col text;
  v_fecha_vent_col text;

  v_sede_expr text;
  v_user_expr text;
  v_fecha_expr text;
begin
  select count(*) into v_existing from public.movimientos_inventario;

  if p_only_if_empty and v_existing > 0 then
    return query select 0::bigint, 0::bigint, 0::bigint,
      'movimientos_inventario ya tiene datos; no se aplico backfill'::text;
    return;
  end if;

  -- Backfill desde COMPRAS
  select t into v_det_comp
  from unnest(array['compra_detalle','compras_detalle','detalle_compras','detalle_compra']) t
  where to_regclass('public.' || t) is not null
  limit 1;

  if v_det_comp is not null and to_regclass('public.compras') is not null then
    v_fk_comp := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_comp and column_name='compra_id') then 'compra_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_comp and column_name='id_compra') then 'id_compra'
      else null
    end;

    v_prod_comp := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_comp and column_name='producto_id') then 'producto_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_comp and column_name='id_producto') then 'id_producto'
      else null
    end;

    v_qty_comp := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_comp and column_name='cantidad') then 'cantidad'
      else null
    end;

    v_sede_comp_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='sede_id') then 'sede_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='id_sede') then 'id_sede'
      else null
    end;

    v_user_comp_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='usuario_id') then 'usuario_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='id_usuario') then 'id_usuario'
      else null
    end;

    v_fecha_comp_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='fecha') then 'fecha'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='created_at') then 'created_at'
      else null
    end;

    if v_fk_comp is not null and v_prod_comp is not null and v_qty_comp is not null then
      v_sede_expr := case when v_sede_comp_col is null then 'null::uuid' else format('c.%I', v_sede_comp_col) end;
      v_user_expr := case when v_user_comp_col is null then 'null::uuid' else format('c.%I', v_user_comp_col) end;
      v_fecha_expr := case when v_fecha_comp_col is null then 'now()' else format('coalesce(c.%I, now())', v_fecha_comp_col) end;

      v_sql := format($fmt$
        insert into public.movimientos_inventario
          (fecha, tipo_movimiento, producto_id, sede_id, cantidad, motivo, usuario_id, origen_tipo, origen_detalle_id)
        select
          %s,
          'COMPRA',
          d.%I,
          %s,
          coalesce(d.%I::numeric, 0),
          'Backfill compra',
          %s,
          'COMPRA',
          d.id::text
        from public.%I d
        join public.compras c on c.id = d.%I
        where d.%I is not null
        on conflict (origen_tipo, origen_detalle_id) do nothing
      $fmt$, v_fecha_expr, v_prod_comp, v_sede_expr, v_qty_comp, v_user_expr, v_det_comp, v_fk_comp, v_prod_comp);

      execute v_sql;
      get diagnostics v_ins_comp = row_count;
    end if;
  end if;

  -- Backfill desde VENTAS
  select t into v_det_vent
  from unnest(array['detalle_ventas','detalle_venta','ventas_detalle','venta_detalles']) t
  where to_regclass('public.' || t) is not null
  limit 1;

  if v_det_vent is not null and to_regclass('public.ventas') is not null then
    v_fk_vent := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_vent and column_name='venta_id') then 'venta_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_vent and column_name='id_venta') then 'id_venta'
      else null
    end;

    v_prod_vent := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_vent and column_name='producto_id') then 'producto_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_vent and column_name='id_producto') then 'id_producto'
      else null
    end;

    v_qty_vent := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_det_vent and column_name='cantidad') then 'cantidad'
      else null
    end;

    v_sede_vent_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='sede_id') then 'sede_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='id_sede') then 'id_sede'
      else null
    end;

    v_user_vent_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='usuario_id') then 'usuario_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='id_usuario') then 'id_usuario'
      else null
    end;

    v_fecha_vent_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='fecha') then 'fecha'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='created_at') then 'created_at'
      else null
    end;

    if v_fk_vent is not null and v_prod_vent is not null and v_qty_vent is not null then
      v_sede_expr := case when v_sede_vent_col is null then 'null::uuid' else format('v.%I', v_sede_vent_col) end;
      v_user_expr := case when v_user_vent_col is null then 'null::uuid' else format('v.%I', v_user_vent_col) end;
      v_fecha_expr := case when v_fecha_vent_col is null then 'now()' else format('coalesce(v.%I, now())', v_fecha_vent_col) end;

      v_sql := format($fmt$
        insert into public.movimientos_inventario
          (fecha, tipo_movimiento, producto_id, sede_id, cantidad, motivo, usuario_id, origen_tipo, origen_detalle_id)
        select
          %s,
          'VENTA',
          d.%I,
          %s,
          -1 * coalesce(d.%I::numeric, 0),
          'Backfill venta',
          %s,
          'VENTA',
          d.id::text
        from public.%I d
        join public.ventas v on v.id = d.%I
        where d.%I is not null
        on conflict (origen_tipo, origen_detalle_id) do nothing
      $fmt$, v_fecha_expr, v_prod_vent, v_sede_expr, v_qty_vent, v_user_expr, v_det_vent, v_fk_vent, v_prod_vent);

      execute v_sql;
      get diagnostics v_ins_vent = row_count;
    end if;
  end if;

  return query
    select
      coalesce(v_ins_comp,0)::bigint,
      coalesce(v_ins_vent,0)::bigint,
      (coalesce(v_ins_comp,0) + coalesce(v_ins_vent,0))::bigint,
      case
        when coalesce(v_ins_comp,0) + coalesce(v_ins_vent,0) = 0
          then 'No se insertaron movimientos. Revise el diagnostico de fuentes.'
        else 'Backfill completado.'
      end::text;
end;
$$;

grant execute on function public.kardex_bootstrap_movimientos(boolean) to authenticated;
