create table private.receipt_vision_daily (
  couple_id uuid not null references public.couples on delete cascade,
  day date not null,
  used integer not null check (used between 1 and 12),
  primary key (couple_id, day)
);
alter table private.receipt_vision_daily enable row level security;

create function private.reserve_receipt_vision(allowed_pair uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare pair_id uuid := private.my_couple(); used_count integer;
begin
  if pair_id is null or allowed_pair is distinct from pair_id then return -2; end if;
  insert into private.receipt_vision_daily as quota (couple_id, day, used)
    values (pair_id, (statement_timestamp() at time zone 'America/Costa_Rica')::date, 1)
    on conflict (couple_id, day) do update set used = quota.used + 1 where quota.used < 12
    returning used into used_count;
  return coalesce(12 - used_count, -1);
end
$$;
create function public.reserve_receipt_vision(allowed_pair uuid) returns integer
language sql security invoker set search_path = '' as $$ select private.reserve_receipt_vision(allowed_pair) $$;
revoke execute on function private.reserve_receipt_vision(uuid), public.reserve_receipt_vision(uuid) from public, anon;
grant execute on function private.reserve_receipt_vision(uuid), public.reserve_receipt_vision(uuid) to authenticated;
