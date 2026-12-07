-- Apply after 001_ironcore_core.sql on an existing Supabase project.
-- Allows only the Supabase service-role API to promote/deactivate application profiles.
create or replace function public.ironcore_guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.active is distinct from old.active)
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.ironcore_is_admin() then
    raise exception 'Only an administrator or trusted service role can change account role or activation';
  end if;
  return new;
end;
$$;

create or replace function public.ironcore_service_update_profile(
  p_user_id uuid,
  p_role text default null,
  p_active boolean default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Supabase service role required'; end if;
  if p_role is not null and p_role not in ('admin','member','trainer') then raise exception 'Invalid profile role'; end if;
  if p_role = 'admin' and exists (select 1 from public.profiles where role='admin' and id <> p_user_id) then
    raise exception 'An administrator already exists';
  end if;
  update public.profiles set role=coalesce(p_role,role), active=coalesce(p_active,active), updated_at=now() where id=p_user_id;
  if not found then raise exception 'Profile not found'; end if;
end;
$$;
revoke all on function public.ironcore_service_update_profile(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.ironcore_service_update_profile(uuid,text,boolean) to service_role;
