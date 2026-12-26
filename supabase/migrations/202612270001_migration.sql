-- A single insert commits the entire snapshot. A retry cannot replace it.
create table public.workspace_migrations (
  singleton boolean primary key default true check (singleton),
  snapshot jsonb not null check (snapshot @> '{"schemaVersion":2}'::jsonb)
);
alter table public.workspace_migrations enable row level security;
revoke all on public.workspace_migrations from public, anon, authenticated;
grant select, insert on public.workspace_migrations to authenticated;
create policy owner_only on public.workspace_migrations to authenticated
  using ((select depth_private.is_owner()))
  with check ((select depth_private.is_owner()));

