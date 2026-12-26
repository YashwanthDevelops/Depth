create table public.workspace_sync (
  owner_id uuid primary key,
  revision integer not null check (revision >= 1),
  snapshot jsonb not null check (snapshot @> '{"schemaVersion":2}'::jsonb),
  updated_at timestamptz not null default now()
);

alter table public.workspace_sync enable row level security;
revoke all on public.workspace_sync from public, anon, authenticated;
grant select, insert, update on public.workspace_sync to authenticated;

create policy owner_only on public.workspace_sync to authenticated
  using (owner_id = (select auth.uid()) and (select depth_private.is_owner()))
  with check (owner_id = (select auth.uid()) and (select depth_private.is_owner()));

create function depth_private.sync_workspace_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.revision <> 1 then
      raise exception 'Initial sync revision must be 1';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Sync owner cannot change';
    end if;
    if new.revision <> old.revision + 1 then
      raise exception 'Stale or invalid sync revision';
    end if;
  end if;
  new.updated_at := now();
  return new;
end
$$;

revoke all on function depth_private.sync_workspace_write() from public, anon, authenticated;

create trigger depth_workspace_sync_write before insert or update on public.workspace_sync
  for each row execute function depth_private.sync_workspace_write();
