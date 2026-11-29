create schema private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  couple_id uuid not null references public.couples on delete cascade,
  seat smallint not null check (seat between 1 and 2),
  unique (couple_id, seat)
);
create table private.invitations (
  couple_id uuid primary key references public.couples on delete cascade,
  email text not null,
  digest bytea unique not null,
  expires_at timestamptz not null
);
alter table private.invitations enable row level security;

create function private.my_couple() returns uuid language sql stable security definer
set search_path = '' as $$
  select couple_id from public.members where user_id = (select auth.uid())
$$;

alter table public.couples enable row level security;
alter table public.members enable row level security;
revoke all on public.couples, public.members from public, anon, authenticated;
grant select on public.couples, public.members to authenticated;
create policy read_couple on public.couples for select to authenticated
  using (id = (select private.my_couple()));
create policy read_members on public.members for select to authenticated
  using (couple_id = (select private.my_couple()));

create table public.plans (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.plans enable row level security;
revoke all on public.plans from public, anon, authenticated;
grant select, insert, update, delete on public.plans to authenticated;
create policy access_plans on public.plans for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.meals (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.meals enable row level security;
revoke all on public.meals from public, anon, authenticated;
grant select, insert, update, delete on public.meals to authenticated;
create policy access_meals on public.meals for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.recipes (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.recipes enable row level security;
revoke all on public.recipes from public, anon, authenticated;
grant select, insert, update, delete on public.recipes to authenticated;
create policy access_recipes on public.recipes for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.shopping (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.shopping enable row level security;
revoke all on public.shopping from public, anon, authenticated;
grant select, insert, update, delete on public.shopping to authenticated;
create policy access_shopping on public.shopping for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.workouts (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.workouts enable row level security;
revoke all on public.workouts from public, anon, authenticated;
grant select, insert, update, delete on public.workouts to authenticated;
create policy access_workouts on public.workouts for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.settings (
  scope uuid not null references public.couples on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.settings enable row level security;
revoke all on public.settings from public, anon, authenticated;
grant select, insert, update, delete on public.settings to authenticated;
create policy access_settings on public.settings for all to authenticated
  using (scope = (select private.my_couple()))
  with check (scope = (select private.my_couple()));

create table public.profiles (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
create policy access_profiles on public.profiles for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));

create table public.portions (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.portions enable row level security;
revoke all on public.portions from public, anon, authenticated;
grant select, insert, update, delete on public.portions to authenticated;
create policy access_portions on public.portions for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));

create table public.activity_checks (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.activity_checks enable row level security;
revoke all on public.activity_checks from public, anon, authenticated;
grant select, insert, update, delete on public.activity_checks to authenticated;
create policy access_activity_checks on public.activity_checks for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));

create table public.exercise_logs (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.exercise_logs enable row level security;
revoke all on public.exercise_logs from public, anon, authenticated;
grant select, insert, update, delete on public.exercise_logs to authenticated;
create policy access_exercise_logs on public.exercise_logs for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));

create table public.cardio (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.cardio enable row level security;
revoke all on public.cardio from public, anon, authenticated;
grant select, insert, update, delete on public.cardio to authenticated;
create policy access_cardio on public.cardio for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));

create table public.measurements (
  scope uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 180),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32000),
  primary key (scope, id)
);
alter table public.measurements enable row level security;
revoke all on public.measurements from public, anon, authenticated;
grant select, insert, update, delete on public.measurements to authenticated;
create policy access_measurements on public.measurements for all to authenticated
  using (scope = (select auth.uid()))
  with check (scope = (select auth.uid()));


create function private.create_couple() returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); pair_id uuid;
begin
  if actor is null then raise exception 'Inicia sesión'; end if;
  perform pg_catalog.pg_advisory_xact_lock(947251);
  select private.my_couple() into pair_id;
  if pair_id is null then
    insert into public.couples default values returning id into pair_id;
    insert into public.members values (actor, pair_id, 1);
  end if;
  return pair_id;
end
$$;

create function private.invite(target_email text) returns text language plpgsql security definer set search_path = '' as $$
declare pair_id uuid := private.my_couple(); token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if auth.uid() is null or pair_id is null then raise exception 'Crea tu pareja primero'; end if;
  if target_email is null or length(trim(target_email)) > 254 or position('@' in target_email) < 2 then
    raise exception 'Ingresa un correo válido';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(947251);
  if (select count(*) from public.members where couple_id = pair_id) <> 1 then raise exception 'La pareja ya está completa'; end if;
  insert into private.invitations values (pair_id, lower(trim(target_email)), sha256(convert_to(token, 'UTF8')), now() + interval '24 hours')
    on conflict (couple_id) do update set email = excluded.email, digest = excluded.digest, expires_at = excluded.expires_at;
  return token;
end
$$;

create function private.accept_invite(token text, replace_solo boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); pair_id uuid; previous_pair uuid;
begin
  if actor is null then raise exception 'Inicia sesión'; end if;
  perform pg_catalog.pg_advisory_xact_lock(947251);
  previous_pair := private.my_couple();
  if previous_pair is not null and (replace_solo is not true or
    (select count(*) from public.members where couple_id = previous_pair) <> 1) then
    raise exception 'Ya perteneces a una pareja';
  end if;
  select i.couple_id into pair_id from private.invitations i
    join auth.users u on u.id = actor and u.email_confirmed_at is not null and lower(u.email) = i.email
    where i.digest = sha256(convert_to(trim(token), 'UTF8')) and i.expires_at > pg_catalog.clock_timestamp();
  if pair_id is null or pair_id = previous_pair then raise exception 'Invitación vencida o inválida para este correo'; end if;
  if previous_pair is not null then
    delete from private.invitations where couple_id = previous_pair;
    delete from public.members where user_id = actor and couple_id = previous_pair;
  end if;
  insert into public.members values (actor, pair_id,
    case when exists (select 1 from public.members where couple_id = pair_id and seat = 1) then 2 else 1 end);
  delete from private.invitations where couple_id = pair_id;
  return pair_id;
end
$$;

create function private.partner_progress(activity_week text) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.activity_checks checks
  join public.members member on member.user_id = checks.scope
  where auth.uid() is not null and member.couple_id = private.my_couple()
    and member.user_id <> auth.uid() and checks.data ->> 'week' = activity_week
    and activity_week ~ '^\d{4}-\d{2}-\d{2}$'
    and checks.data -> 'done' = 'true'::jsonb
$$;

create function public.create_couple() returns uuid language sql set search_path = '' as $$ select private.create_couple() $$;
create function public.invite(target_email text) returns text language sql set search_path = '' as $$ select private.invite(target_email) $$;
create function public.accept_invite(token text, replace_solo boolean default false) returns uuid language sql set search_path = '' as $$ select private.accept_invite(token, replace_solo) $$;
create function public.partner_progress(activity_week text) returns integer language sql stable set search_path = '' as $$ select private.partner_progress(activity_week) $$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function public.create_couple(), public.invite(text), public.accept_invite(text, boolean), public.partner_progress(text) from public, anon;
grant execute on function public.create_couple(), public.invite(text), public.accept_invite(text, boolean), public.partner_progress(text) to authenticated;
