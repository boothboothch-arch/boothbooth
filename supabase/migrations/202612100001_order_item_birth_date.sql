-- A production detail on each garment, controlled by the product's
-- customization_config.birthDateEnabled switch. Existing items stay empty.
alter table public.order_items add column birth_date date;

-- Preserve the existing reservation, stock, shipping, image and pricing routines.
-- Patch every write path atomically; abort if any expected source no longer matches.
do $migration$
declare
  routine text;
  definition text;
  updated text;
  replacements text[][];
  replacement text[];
begin
  foreach routine in array array[
    'public.submit_order(text,text,jsonb,text,text,text)',
    'public.update_customer_order_v2(uuid,jsonb)',
    'public.admin_update_order_item_v1(uuid,uuid,jsonb,uuid)'
  ] loop
    definition := pg_get_functiondef(routine::regprocedure);
    if routine like 'public.submit_order(%' then
      replacements := array[
        array['initial_text, initial_line_count, sticker_selected,',
              'initial_text, initial_line_count, birth_date, sticker_selected,'],
        array[$old$coalesce((item->>'initialLineCount')::smallint, 1),$old$,
              $new$coalesce((item->>'initialLineCount')::smallint, 1),
      case when coalesce((product.customization_config->>'birthDateEnabled')::boolean, false)
        then nullif(item->>'birthDate', '')::date else null end,$new$]
      ];
    elsif routine like 'public.update_customer_order_v2(%' then
      replacements := array[
        array[$old$initial_text = coalesce(trim(item->>'initialText'), ''),$old$,
              $new$initial_text = coalesce(trim(item->>'initialText'), ''),
      birth_date = case when item ? 'birthDate' then nullif(item->>'birthDate', '')::date else target_item.birth_date end,$new$]
      ];
    else
      replacements := array[
        array['initial_text = initial_text_value,', $new$initial_text = initial_text_value,
    birth_date = case when p_payload ? 'birthDate' then nullif(p_payload->>'birthDate', '')::date else target_item.birth_date end,$new$],
        array[$old$'initialText', target_item.initial_text,$old$,
              $new$'initialText', target_item.initial_text, 'birthDate', target_item.birth_date,$new$],
        array[$old$'initialText', initial_text,$old$,
              $new$'initialText', initial_text, 'birthDate', birth_date,$new$]
      ];
    end if;
    foreach replacement slice 1 in array replacements loop
      updated := replace(definition, replacement[1], replacement[2]);
      if updated = definition then
        raise exception 'ORDER_ITEM_BIRTH_DATE_PATCH_NOT_FOUND: % / %', routine, replacement[1];
      end if;
      definition := updated;
    end loop;
    execute definition;
  end loop;
end;
$migration$;
