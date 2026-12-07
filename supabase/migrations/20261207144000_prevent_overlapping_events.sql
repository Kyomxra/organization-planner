create or replace function public.prevent_overlapping_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('public.events'),
    pg_catalog.hashtext(new.organization_id::text)
  );

  if exists (
    select 1
    from public.events existing
    where existing.organization_id = new.organization_id
      and existing.id is distinct from new.id
      and existing.start_at < new.end_at
      and existing.end_at > new.start_at
  ) then
    raise exception using
      errcode = '23P01',
      message = 'Another event already overlaps with this time.';
  end if;

  return new;
end;
$$;

drop trigger if exists events_prevent_time_overlap on public.events;
create trigger events_prevent_time_overlap
before insert or update of organization_id, start_at, end_at on public.events
for each row execute function public.prevent_overlapping_events();
