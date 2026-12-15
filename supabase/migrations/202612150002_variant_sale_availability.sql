create function private.sale_has_orderable_products(p_sale_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.products as product
    where product.sale_id = p_sale_id and product.active
      and not exists (
        select 1
        from jsonb_array_elements(product.option_groups) as option_group(config)
        where coalesce((config->>'active')::boolean, true)
          and coalesce((config->>'required')::boolean, false)
          and jsonb_array_length(coalesce(config->'variantAxes', '[]'::jsonb)) > 0
          and not exists (
            select 1
            from jsonb_array_elements(config->'values') as option_value(config)
            where coalesce((option_value.config->>'active')::boolean, true)
              and jsonb_typeof(option_value.config->'variantValues') = 'object'
          )
      )
  );
$$;

do $migration$
declare
  target_function regprocedure;
  definition text;
  anchor text := 'when remaining = 0 and submitted >= sale.order_limit then ''sold_out''';
  claim_anchor text := 'perform private.expire_reservations(sale.id);';
begin
  foreach target_function in array array[
    'public.get_sale_status()'::regprocedure,
    'public.get_test_sale_status(uuid)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target_function);
    if strpos(definition, anchor) = 0 then raise exception 'Sale status definition changed: %', target_function; end if;
    execute replace(definition, anchor,
      'when not private.sale_has_orderable_products(sale.id) then ''sold_out''' || E'\n    ' || anchor);
  end loop;

  foreach target_function in array array[
    'public.claim_reservation(text)'::regprocedure,
    'public.claim_test_reservation(text,uuid)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target_function);
    if strpos(definition, claim_anchor) = 0 then raise exception 'Reservation definition changed: %', target_function; end if;
    execute replace(definition, claim_anchor,
      'if not private.sale_has_orderable_products(sale.id) then raise exception ''NO_ORDERABLE_PRODUCTS''; end if;' || E'\n  ' || claim_anchor);
  end loop;
end;
$migration$;
