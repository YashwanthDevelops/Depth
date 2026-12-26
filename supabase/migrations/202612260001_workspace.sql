create schema depth_private;
revoke all on schema depth_private from public, anon, authenticated;
create table depth_private.owner (
  singleton boolean primary key default true check (singleton),
  email text not null
);
revoke all on depth_private.owner from public, anon, authenticated;

create function depth_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join auth.identities i on i.user_id = u.id
    join depth_private.owner o on lower(o.email) = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and u.raw_app_meta_data->>'provider' = 'google'
      and i.provider = 'google'
      and lower(i.identity_data->>'email') = lower(o.email)
      and i.identity_data->'email_verified' = 'true'::jsonb
  )
$$;
revoke all on function depth_private.is_owner() from public, anon;
grant execute on function depth_private.is_owner() to authenticated;

create table public.workspace_preferences (
  singleton boolean primary key default true check (singleton),
  landing_page text not null check (landing_page in
    ('roadmap','planner','problems','revision','knowledge','mistakes','mocks'))
);
alter table public.workspace_preferences enable row level security;
revoke all on public.workspace_preferences from public, anon, authenticated;
grant select, insert, update on public.workspace_preferences to authenticated;
create policy owner_only on public.workspace_preferences to authenticated
  using ((select depth_private.is_owner()))
  with check ((select depth_private.is_owner()));
-- Use a dedicated project. Reject registration before Auth creates a user.
create function depth_private.allow_owner_registration() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data->>'provider' is distinct from 'google'
    or not exists (select 1 from depth_private.owner where lower(email) = lower(new.email))
  then
    raise exception 'Registration disabled';
  end if;
  return new;
end
$$;
revoke all on function depth_private.allow_owner_registration() from public, anon, authenticated;
create trigger depth_owner_registration before insert on auth.users
  for each row execute function depth_private.allow_owner_registration();
