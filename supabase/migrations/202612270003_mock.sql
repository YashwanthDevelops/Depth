create table depth_private.mock_starts (
  owner_id uuid not null,
  slot_id text not null,
  started_at timestamptz not null default now(),
  pair_order integer not null check (pair_order between 1 and 27),
  duration_minutes integer not null check (duration_minutes between 15 and 240),
  primary key (owner_id, slot_id)
);
revoke all on depth_private.mock_starts from public, anon, authenticated;

-- Only timing and anonymous ordinals cross the database boundary.
create function public.start_mock(requested_slot text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  workspace jsonb;
  cycle jsonb;
  slot jsonb;
  config jsonb;
  today date;
  sitting depth_private.mock_starts;
begin
  if uid is null or depth_private.is_owner() is not true then return null; end if;
  select snapshot->'data' into workspace from public.workspace_sync where owner_id = uid for update;
  cycle := workspace #> '{plannerState,activeCycle}';
  config := workspace #> '{learningSettings,studyDay}';
  today := ((now() at time zone coalesce(config->>'timezone','Asia/Kolkata'))
    - make_interval(hours => coalesce((config->>'boundaryHour')::int,4),
                    mins => coalesce((config->>'boundaryMinute')::int,0)))::date;
  select value into slot from jsonb_array_elements(cycle->'mockSlots')
    where value->>'id' = requested_slot and value->>'cycleId' = cycle->>'id'
      and cycle->>'status' = 'active' and value->>'status' = 'scheduled'
      and (value->>'scheduledDate')::date <= today
      and requested_slot = (cycle->>'id') || '-mock-' || lpad(value->>'pairOrder',2,'0')
      and value->>'pairId' = 'mock-pair-' || lpad(value->>'pairOrder',2,'0');
  if slot is null or exists (select from jsonb_array_elements(workspace #> '{plannerState,mockSessions}')
    where value->>'slotId' = requested_slot) then return null; end if;
  select * into sitting from depth_private.mock_starts where owner_id = uid and slot_id = requested_slot;
  if not found then
    if exists (select from depth_private.mock_starts s where s.owner_id = uid
      and s.started_at + make_interval(mins => s.duration_minutes) > now()
      and not exists (select from jsonb_array_elements(workspace #> '{plannerState,mockSessions}') q
        where q->>'slotId' = s.slot_id)) then return null; end if;
    insert into depth_private.mock_starts(owner_id,slot_id,pair_order,duration_minutes)
      values(uid,requested_slot,(slot->>'pairOrder')::int,(slot->>'durationMinutes')::int)
      returning * into sitting;
  end if;
  return jsonb_build_object('startedAtMs',floor(extract(epoch from sitting.started_at)*1000),
    'durationMinutes',sitting.duration_minutes,'pairOrder',sitting.pair_order);
end $$;
revoke all on function public.start_mock(text) from public, anon;
grant execute on function public.start_mock(text) to authenticated;
