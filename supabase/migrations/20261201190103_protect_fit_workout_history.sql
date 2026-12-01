create function private.lock_fit_workout(couple_id uuid, workout_day text) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('fit-pareja:workout:' || couple_id::text || ':' || workout_day, 0)
  )
$$;

create function private.protect_fit_workout_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The existing policies still authorize writes. Check membership before checking history.
  if new.scope is distinct from private.my_couple() then
    return new;
  end if;

  if new.id !~ '^\d{4}-\d{2}-\d{2}$'
    or new.id < (statement_timestamp() at time zone 'America/Costa_Rica')::date::text then
    raise exception using errcode = 'FP001', message = 'No se pueden cambiar entrenamientos de fechas anteriores.';
  end if;

  perform private.lock_fit_workout(new.scope, new.id);
  if exists (
    select 1
    from public.members as member
    join public.activity_checks as checks on checks.scope = member.user_id
    where member.couple_id = new.scope
      and checks.id like new.id || ':workout:%'
      and checks.data->'done' = 'true'::jsonb
  ) or exists (
    select 1
    from public.members as member
    join public.exercise_logs as logs on logs.scope = member.user_id
    where member.couple_id = new.scope
      and logs.id like new.id || ':workout:%'
  ) then
    raise exception using errcode = 'FP001',
      message = 'El entrenamiento del ' || new.id || ' ya tiene registros de ejecución.';
  end if;

  return new;
end
$$;

create function private.lock_fit_workout_execution() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  couple_id uuid;
begin
  if new.scope is distinct from auth.uid()
    or new.id !~ '^\d{4}-\d{2}-\d{2}:workout:\d+$' then
    return new;
  end if;
  couple_id := private.my_couple();
  if couple_id is not null then
    perform private.lock_fit_workout(couple_id, pg_catalog.left(new.id, 10));
  end if;
  return new;
end
$$;

revoke execute on function private.lock_fit_workout(uuid, text),
  private.protect_fit_workout_history(), private.lock_fit_workout_execution()
  from public, anon, authenticated;

create trigger fit_workout_history_guard
before insert or update on public.workouts
for each row execute function private.protect_fit_workout_history();

create trigger fit_workout_check_lock
before insert or update on public.activity_checks
for each row execute function private.lock_fit_workout_execution();

create trigger fit_workout_log_lock
before insert or update on public.exercise_logs
for each row execute function private.lock_fit_workout_execution();
