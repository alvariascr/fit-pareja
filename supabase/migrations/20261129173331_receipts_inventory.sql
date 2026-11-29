create table public.receipts (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 196608),
  check (coalesce(length(data->>'identity'), 0) between 1 and 250),
  check (coalesce(data->>'fileHash', '') ~ '^([a-f0-9]{64})?$'),
  check (coalesce(jsonb_typeof(data->'lines'), '') = 'array'),
  primary key (scope, id)
);
alter table public.receipts enable row level security;
revoke all on public.receipts from public, anon, authenticated;
grant select, insert, update, delete on public.receipts to authenticated;
create policy access_receipts on public.receipts for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));
create unique index receipts_identity on public.receipts (scope, (data->>'identity'));
create unique index receipts_file_hash on public.receipts (scope, (data->>'fileHash'))
  where coalesce(data->>'fileHash', '') <> '';

create table public.pantry_stock (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 10000),
  primary key (scope, id)
);
alter table public.pantry_stock enable row level security;
revoke all on public.pantry_stock from public, anon, authenticated;
grant select, insert, update, delete on public.pantry_stock to authenticated;
create policy access_pantry_stock on public.pantry_stock for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.pantry_movements (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 10000),
  primary key (scope, id)
);
alter table public.pantry_movements enable row level security;
revoke all on public.pantry_movements from public, anon, authenticated;
grant select, insert, update, delete on public.pantry_movements to authenticated;
create policy access_pantry_movements on public.pantry_movements for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-receipts', 'private-receipts', false, 12582912, array['image/jpeg','image/png','image/webp','application/pdf']);

create policy receipts_attachment_read on storage.objects for select to authenticated
  using (bucket_id = 'private-receipts' and split_part(name, '/', 1) = (select private.my_couple())::text);
create policy receipts_attachment_delete on storage.objects for delete to authenticated
  using (bucket_id = 'private-receipts' and split_part(name, '/', 1) = (select private.my_couple())::text);
create policy receipts_attachment_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'private-receipts' and exists (
    select 1 from public.receipts r
    where r.scope = (select private.my_couple()) and name = r.scope::text || '/' || r.id
  ));

create function public.consume_pantry(lot_id text, consumed numeric, depleted boolean, expiry text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare pair_id uuid := private.my_couple(); result jsonb; maximum numeric;
begin
  if pair_id is null or consumed is null or consumed < 0 or consumed > 1000000 or depleted is null then
    raise exception 'Movimiento inválido';
  end if;
  if position(':' in lot_id) = 0 then
    select (data->>'quantity')::numeric into maximum from public.pantry_stock where scope = pair_id and id = lot_id for update;
  else
    select coalesce((a.item->>'weight')::numeric, (a.item->>'quantity')::numeric) into maximum
    from public.receipts r cross join lateral jsonb_array_elements(r.data->'lines') a(item)
    where r.scope = pair_id and r.id = split_part(lot_id, ':', 1) and a.item->>'id' = split_part(lot_id, ':', 2)
      and a.item->>'category' not in ('Otros', 'Limpieza')
      and (a.item->>'weight' is not null or coalesce(a.item->>'unit', '') <> '')
    for update of r;
  end if;
  if maximum is null or maximum <= 0 or consumed > maximum then raise exception 'Cantidad no disponible'; end if;
  insert into public.pantry_movements as movement (scope, id, data)
    values (pair_id, lot_id, jsonb_strip_nulls(jsonb_build_object('amount', consumed, 'empty', depleted, 'expiry', expiry)))
  on conflict (scope, id) do update set data = jsonb_strip_nulls(jsonb_build_object(
    'amount', (movement.data->>'amount')::numeric + consumed,
    'empty', depleted or (movement.data->>'empty')::boolean,
    'expiry', coalesce(expiry, movement.data->>'expiry')
  ))
  where (movement.data->>'amount')::numeric + consumed <= maximum
    and ((movement.data->>'empty')::boolean is false or consumed = 0)
  returning data into result;
  if result is null then raise exception 'Cantidad no disponible'; end if;
  return result;
end
$$;
revoke execute on function public.consume_pantry(text, numeric, boolean, text) from public, anon;
grant execute on function public.consume_pantry(text, numeric, boolean, text) to authenticated;

create function private.remove_pantry_movements() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.pantry_movements where scope = old.scope and
    (id = old.id or starts_with(id, old.id || ':'));
  return old;
end
$$;
revoke execute on function private.remove_pantry_movements() from public, anon;
create trigger clean_receipt_movements after delete on public.receipts
for each row execute function private.remove_pantry_movements();
create trigger clean_stock_movements after delete on public.pantry_stock
for each row execute function private.remove_pantry_movements();
