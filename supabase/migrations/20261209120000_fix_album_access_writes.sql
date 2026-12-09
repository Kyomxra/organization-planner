-- Saving division access from the folder card inserts into
-- album_folder_division_access. The old write policies joined album_folders,
-- and folder visibility reads this table, so the save looped forever.
-- Resolve the folder's organization through the security-definer helper.

drop policy if exists "Executives can insert album folder access"
  on public.album_folder_division_access;
drop policy if exists "Executives can update album folder access"
  on public.album_folder_division_access;
drop policy if exists "Executives can delete album folder access"
  on public.album_folder_division_access;

create policy "Executives can insert album folder access"
on public.album_folder_division_access
for insert
to authenticated
with check (
  exists (
    select 1
    from public.organization_members om
    join public.divisions d
      on d.organization_id = om.organization_id
     and d.id = album_folder_division_access.division_id
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.role = 'executive'::public.org_role
  )
);

create policy "Executives can update album folder access"
on public.album_folder_division_access
for update
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    join public.divisions d
      on d.organization_id = om.organization_id
     and d.id = album_folder_division_access.division_id
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.role = 'executive'::public.org_role
  )
)
with check (
  exists (
    select 1
    from public.organization_members om
    join public.divisions d
      on d.organization_id = om.organization_id
     and d.id = album_folder_division_access.division_id
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.role = 'executive'::public.org_role
  )
);

create policy "Executives can delete album folder access"
on public.album_folder_division_access
for delete
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    join public.divisions d
      on d.organization_id = om.organization_id
     and d.id = album_folder_division_access.division_id
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.role = 'executive'::public.org_role
  )
);
