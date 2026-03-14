-- Diagnostico de fuentes de Kardex en una sola consulta
-- Uso:
-- select * from public.kardex_diagnostico('<producto_uuid>'::uuid, '<sede_uuid>'::uuid);
-- select * from public.kardex_diagnostico(); -- global (sin parametros)
-- select * from public.kardex_diagnostico(null::uuid, null::uuid); -- global (con tipos explicitos)

create or replace function public.kardex_diagnostico(
  p_producto_id uuid,
  p_sede_id uuid
)
returns table(
  fuente text,
  tabla text,
  existe boolean,
  registros bigint,
  estado text,
  detalle text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table text;
  v_producto_col text;
  v_sede_col text;
  v_fk_col text;
  v_sql text;
  v_count bigint;
  v_has_compras boolean;
  v_has_ventas boolean;
  v_sede_compra_col text;
  v_sede_venta_col text;
begin
  -- 1) movimientos_inventario
  v_table := case when to_regclass('public.movimientos_inventario') is not null then 'movimientos_inventario' else null end;

  if v_table is null then
    return query
    select
      'movimientos_inventario'::text,
      'movimientos_inventario'::text,
      false,
      0::bigint,
      'FALTA_TABLA'::text,
      'No existe la tabla de movimientos canonica'::text;
  else
    v_producto_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='producto_id') then 'producto_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_producto') then 'id_producto'
      else null
    end;

    v_sede_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='sede_id') then 'sede_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_sede') then 'id_sede'
      else null
    end;

    if v_producto_col is null then
      return query
      select
        'movimientos_inventario'::text,
        v_table,
        true,
        0::bigint,
        'COLUMNAS_FALTANTES'::text,
        'No existe columna producto_id/id_producto'::text;
    else
      v_sql := format('select count(*) from public.%I where 1=1', v_table);

      if p_producto_id is not null then
        v_sql := v_sql || format(' and %I = $1', v_producto_col);
      end if;

      if p_sede_id is not null and v_sede_col is not null then
        v_sql := v_sql || format(' and %I = $2', v_sede_col);
      end if;

      execute v_sql into v_count using p_producto_id, p_sede_id;

      return query
      select
        'movimientos_inventario'::text,
        v_table,
        true,
        coalesce(v_count, 0)::bigint,
        (case when coalesce(v_count,0)=0 then 'VACIA' else 'OK' end)::text,
        (
          case when p_sede_id is not null and v_sede_col is null
            then 'Sin filtro por sede: columna sede_id/id_sede no existe'
            else 'Consulta aplicada correctamente'
          end
        )::text;
    end if;
  end if;

  -- 2) compras + detalle
  v_has_compras := to_regclass('public.compras') is not null;
  select t into v_table
  from unnest(array['compra_detalle','compras_detalle','detalle_compras','detalle_compra']) t
  where to_regclass('public.' || t) is not null
  limit 1;

  if v_table is null then
    return query
    select
      'compras_detalle'::text,
      null::text,
      false,
      0::bigint,
      'FALTA_TABLA'::text,
      'No existe ninguna tabla de detalle de compras conocida'::text;
  elsif not v_has_compras then
    return query
    select
      'compras_detalle'::text,
      v_table,
      true,
      0::bigint,
      'FALTA_TABLA_CABECERA'::text,
      'No existe la tabla compras'::text;
  else
    v_fk_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='compra_id') then 'compra_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_compra') then 'id_compra'
      else null
    end;

    v_producto_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='producto_id') then 'producto_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_producto') then 'id_producto'
      else null
    end;

    v_sede_compra_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='sede_id') then 'sede_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='compras' and column_name='id_sede') then 'id_sede'
      else null
    end;

    if v_fk_col is null or v_producto_col is null then
      return query
      select
        'compras_detalle'::text,
        v_table,
        true,
        0::bigint,
        'COLUMNAS_FALTANTES'::text,
        'Falta compra_id/id_compra o producto_id/id_producto'::text;
    else
      v_sql := format('select count(*) from public.%I d join public.compras c on c.id = d.%I where 1=1', v_table, v_fk_col);

      if p_producto_id is not null then
        v_sql := v_sql || format(' and d.%I = $1', v_producto_col);
      end if;

      if p_sede_id is not null and v_sede_compra_col is not null then
        v_sql := v_sql || format(' and c.%I = $2', v_sede_compra_col);
      end if;

      execute v_sql into v_count using p_producto_id, p_sede_id;

      return query
      select
        'compras_detalle'::text,
        v_table,
        true,
        coalesce(v_count, 0)::bigint,
        (case when coalesce(v_count,0)=0 then 'VACIA' else 'OK' end)::text,
        (
          case when p_sede_id is not null and v_sede_compra_col is null
            then 'Sin filtro por sede: compras no tiene sede_id/id_sede'
            else 'Consulta aplicada correctamente'
          end
        )::text;
    end if;
  end if;

  -- 3) ventas + detalle
  v_has_ventas := to_regclass('public.ventas') is not null;
  select t into v_table
  from unnest(array['detalle_ventas','detalle_venta','ventas_detalle','venta_detalles']) t
  where to_regclass('public.' || t) is not null
  limit 1;

  if v_table is null then
    return query
    select
      'ventas_detalle'::text,
      null::text,
      false,
      0::bigint,
      'FALTA_TABLA'::text,
      'No existe ninguna tabla de detalle de ventas conocida'::text;
  elsif not v_has_ventas then
    return query
    select
      'ventas_detalle'::text,
      v_table,
      true,
      0::bigint,
      'FALTA_TABLA_CABECERA'::text,
      'No existe la tabla ventas'::text;
  else
    v_fk_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='venta_id') then 'venta_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_venta') then 'id_venta'
      else null
    end;

    v_producto_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='producto_id') then 'producto_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name=v_table and column_name='id_producto') then 'id_producto'
      else null
    end;

    v_sede_venta_col := case
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='sede_id') then 'sede_id'
      when exists(select 1 from information_schema.columns where table_schema='public' and table_name='ventas' and column_name='id_sede') then 'id_sede'
      else null
    end;

    if v_fk_col is null or v_producto_col is null then
      return query
      select
        'ventas_detalle'::text,
        v_table,
        true,
        0::bigint,
        'COLUMNAS_FALTANTES'::text,
        'Falta venta_id/id_venta o producto_id/id_producto'::text;
    else
      v_sql := format('select count(*) from public.%I d join public.ventas v on v.id = d.%I where 1=1', v_table, v_fk_col);

      if p_producto_id is not null then
        v_sql := v_sql || format(' and d.%I = $1', v_producto_col);
      end if;

      if p_sede_id is not null and v_sede_venta_col is not null then
        v_sql := v_sql || format(' and v.%I = $2', v_sede_venta_col);
      end if;

      execute v_sql into v_count using p_producto_id, p_sede_id;

      return query
      select
        'ventas_detalle'::text,
        v_table,
        true,
        coalesce(v_count, 0)::bigint,
        (case when coalesce(v_count,0)=0 then 'VACIA' else 'OK' end)::text,
        (
          case when p_sede_id is not null and v_sede_venta_col is null
            then 'Sin filtro por sede: ventas no tiene sede_id/id_sede'
            else 'Consulta aplicada correctamente'
          end
        )::text;
    end if;
  end if;
end;
$$;

create or replace function public.kardex_diagnostico()
returns table(
  fuente text,
  tabla text,
  existe boolean,
  registros bigint,
  estado text,
  detalle text
)
language sql
security definer
set search_path = public
as $$
  select * from public.kardex_diagnostico(null::uuid, null::uuid);
$$;

grant execute on function public.kardex_diagnostico(uuid, uuid) to authenticated;
grant execute on function public.kardex_diagnostico() to authenticated;
