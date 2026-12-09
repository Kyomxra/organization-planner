-- Creating a folder uses insert ... returning. The select policy called
-- can_view_album_folder(id), a stable function that reads album_folders again.
-- That lookup cannot see the row being inserted, so every create failed with
-- a row-level security error. Check the current row's columns directly.
-- The rules match can_view_album_folder.

drop policy if exists "Members can view permitted album folders" on public.album_folders;

create policy "Members can view permitted album folders"
on public.album_folders
for select
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    where om.organization_id = album_folders.organization_id
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and (
        om.role::text = 'executive'
        or album_folders.access_control_enabled = false
        or (
          om.role::text = 'coordinator'
          and album_folders.created_by = om.user_id
          and album_folders.division_id is not null
          and album_folders.division_id = om.division_id
        )
        or exists (
          select 1
          from public.album_folder_division_access da
          where da.folder_id = album_folders.id
            and da.division_id = om.division_id
            and da.access_level in ('view_only', 'can_edit')
        )
      )
  )
);
