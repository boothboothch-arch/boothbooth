-- An item may keep its original variant after that combination stops selling.
-- New selections still have to match the current catalog.
create function private.resolve_edited_product_options(
  p_product public.products,
  p_selected jsonb,
  p_item public.order_items
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  variant_group jsonb;
  group_index bigint;
  prior_variant jsonb;
  prior_selection jsonb := coalesce(p_item.selected_options, '[]'::jsonb);
  keeps_prior_variant boolean;
  skips_new_variant_group boolean;
begin
  select group_entry.config, group_entry.position
  into variant_group, group_index
  from jsonb_array_elements(p_product.option_groups) with ordinality as group_entry(config, position)
  where jsonb_typeof(group_entry.config->'variantAxes') = 'array'
  limit 1;

  if variant_group is null or jsonb_typeof(p_selected) is distinct from 'array' then
    return private.resolve_product_options(p_product, p_selected);
  end if;

  select option_entry.value into prior_variant
  from jsonb_array_elements(prior_selection) as option_entry
  where option_entry.value->>'groupId' = variant_group->>'id'
  limit 1;

  keeps_prior_variant := prior_variant is not null and p_selected ? (prior_variant->>'valueId');
  skips_new_variant_group := prior_variant is null and not exists (
    select 1 from jsonb_array_elements(variant_group->'values') as variant_option(value)
    where p_selected ? (variant_option.value->>'id')
  );

  if keeps_prior_variant or skips_new_variant_group then
    if (select array_agg(id order by id) from jsonb_array_elements_text(p_selected) as submitted(id))
      is not distinct from (select array_agg(value->>'valueId' order by value->>'valueId') from jsonb_array_elements(prior_selection)) then
      return jsonb_build_object(
        'surcharge', p_item.option_surcharge,
        'snapshot', prior_selection,
        'lineAmount', p_item.line_amount
      );
    end if;

    if skips_new_variant_group then
      -- The order predates this choice. Other options are still validated normally.
      variant_group := variant_group || jsonb_build_object('active', false);
    else
      -- Keep the historical variant while using the current rules for other options.
      variant_group := variant_group || jsonb_build_object(
        'name', prior_variant->>'groupName',
        'values', jsonb_build_array(jsonb_build_object(
          'id', prior_variant->>'valueId',
          'label', prior_variant->>'valueLabel',
          'priceDelta', prior_variant->'priceDelta',
          'active', true
        ))
      );
    end if;
    p_product.option_groups := jsonb_set(p_product.option_groups, array[(group_index - 1)::text], variant_group);
  end if;
  return private.resolve_product_options(p_product, p_selected)
    || jsonb_build_object('unitPrice', p_product.unit_price);
end;
$$;

revoke all on function private.resolve_edited_product_options(public.products,jsonb,public.order_items) from public;

-- Keep the current order image, shipping, and customization routines intact.
do $migration$
declare
  routine text;
  definition text;
  updated text;
  replacements text[][];
  replacement text[];
begin
  foreach routine in array array[
    'public.update_customer_order_v2(uuid,jsonb)',
    'public.admin_update_order_item_v1(uuid,uuid,jsonb,uuid)'
  ] loop
    definition := pg_get_functiondef(routine::regprocedure);
    if routine like 'public.update_customer_order_v2(%' then
      replacements := array[
        array['  item_surcharge integer;', $new$  item_surcharge integer;
  item_line_amount integer;$new$],
        array[$old$option_result := private.resolve_product_options(product, coalesce(item->'selectedOptionValueIds', '[]'::jsonb));
    item_surcharge := (option_result->>'surcharge')::integer;$old$,
              $new$option_result := private.resolve_edited_product_options(product, coalesce(item->'selectedOptionValueIds', '[]'::jsonb), target_item);
    item_surcharge := (option_result->>'surcharge')::integer;
    item_line_amount := coalesce((option_result->>'lineAmount')::integer, product.unit_price + item_surcharge);$new$],
        array['line_amount = product.unit_price + item_surcharge,',
              'unit_price = coalesce((option_result->>''unitPrice'')::integer, target_item.unit_price), line_amount = item_line_amount,'],
        array['subtotal := subtotal + product.unit_price + item_surcharge;', 'subtotal := subtotal + item_line_amount;']
      ];
    else
      replacements := array[
        array['private.resolve_product_options(target_product, selected_value_ids)',
              'private.resolve_edited_product_options(target_product, selected_value_ids, target_item)']
      ];
    end if;
    foreach replacement slice 1 in array replacements loop
      updated := replace(definition, replacement[1], replacement[2]);
      if updated = definition then
        raise exception 'VARIANT_ORDER_EDIT_PATCH_NOT_FOUND: % / %', routine, replacement[1];
      end if;
      definition := updated;
    end loop;
    execute definition;
  end loop;
end;
$migration$;
