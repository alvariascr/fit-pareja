create function private.partner_overview(activity_week text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', coalesce(nullif(left(trim(profile.data->>'name'), 60), ''), 'Mi pareja'),
    'count', private.partner_progress(activity_week)
  )
  from public.members member
  left join public.profiles profile on profile.scope = member.user_id and profile.id = 'profile'
  where member.couple_id = private.my_couple() and member.user_id <> auth.uid()
    and activity_week ~ '^\d{4}-\d{2}-\d{2}$'
$$;

create function public.partner_overview(activity_week text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.partner_overview(activity_week)
$$;

revoke execute on function private.partner_overview(text), public.partner_overview(text) from public, anon;
grant execute on function private.partner_overview(text), public.partner_overview(text) to authenticated;
