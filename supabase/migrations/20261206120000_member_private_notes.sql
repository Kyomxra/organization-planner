begin;

alter table public.notes
  add column is_member_private boolean not null default false,
  add constraint notes_member_private_not_shared
    check (not is_member_private or not share_with_all_members);

-- Record the author's role at creation so later membership changes cannot unlock sharing.
create function public.set_member_note_privacy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.is_member_private := public.has_org_role(
      new.organization_id, array['member']::public.org_role[]
    );
  elsif new.is_member_private is distinct from old.is_member_private
    or (
      old.is_member_private and (
        new.id is distinct from old.id
        or new.organization_id is distinct from old.organization_id
        or new.author_id is distinct from old.author_id
      )
    ) then
    raise exception 'Member note privacy and ownership cannot be changed.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger notes_set_member_privacy
before insert or update on public.notes
for each row execute function public.set_member_note_privacy();

-- Apply the owner check even when an existing policy grants wider access.
create policy notes_member_privacy
on public.notes as restrictive for all to authenticated
using (not is_member_private or author_id = (select auth.uid()))
with check (not is_member_private or author_id = (select auth.uid()));

create policy notes_member_private_select
on public.notes for select to authenticated
using (is_member_private and author_id = (select auth.uid()));

create policy notes_member_private_insert
on public.notes for insert to authenticated
with check (is_member_private and author_id = (select auth.uid()));

create policy notes_member_private_update
on public.notes for update to authenticated
using (is_member_private and author_id = (select auth.uid()))
with check (is_member_private and author_id = (select auth.uid()));

create policy notes_member_private_delete
on public.notes for delete to authenticated
using (is_member_private and author_id = (select auth.uid()));

-- Check the parent regardless of its visibility to the caller.
create function public.note_allows_audience(p_organization_id uuid, p_note_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.notes n
    where n.organization_id = p_organization_id
      and n.id = p_note_id
      and not n.is_member_private
  );
$$;

revoke all on function public.note_allows_audience(uuid, uuid) from public;
grant execute on function public.note_allows_audience(uuid, uuid) to authenticated;

create policy note_audience_roles_member_privacy
on public.note_audience_roles as restrictive for all to authenticated
using (public.note_allows_audience(organization_id, note_id))
with check (public.note_allows_audience(organization_id, note_id));

create policy note_audience_divisions_member_privacy
on public.note_audience_divisions as restrictive for all to authenticated
using (public.note_allows_audience(organization_id, note_id))
with check (public.note_allows_audience(organization_id, note_id));

commit;
