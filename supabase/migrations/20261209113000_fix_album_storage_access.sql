-- Album files live at {organization_id}/{folder_id}/{file}.
-- The previous storage policies compared those segments to album_folders.name,
-- which is the display title, so upload, preview, and delete never matched.
-- Members may read only their own division's access rows so the app can hide
-- upload without exposing every division's settings. Executives keep their
-- existing select policy. No new write access for coordinators or members.

drop policy if exists "Members can view permitted album files" on storage.objects;
drop policy if exists "Members can upload to editable album files" on storage.objects;
drop policy if exists "Permitted managers can delete album files" on storage.objects;
drop policy if exists "Executives and coordinators can delete album files" on storage.objects;

create policy "Members can view permitted album files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'organization-albums'
  and exists (
    select 1
    from public.album_folders af
    where af.organization_id::text = (storage.foldername(objects.name))[1]
      and af.id::text = (storage.foldername(objects.name))[2]
      and public.can_view_album_folder(af.id)
  )
);

create policy "Members can upload to editable album files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'organization-albums'
  and exists (
    select 1
    from public.album_folders af
    where af.organization_id::text = (storage.foldername(objects.name))[1]
      and af.id::text = (storage.foldername(objects.name))[2]
      and public.can_edit_album_folder(af.id)
  )
);

create policy "Permitted managers can delete album files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'organization-albums'
  and exists (
    select 1
    from public.album_folders af
    where af.organization_id::text = (storage.foldername(objects.name))[1]
      and af.id::text = (storage.foldername(objects.name))[2]
      and public.can_manage_album_folder(af.id)
  )
);

drop policy if exists "Members can view their division album access"
  on public.album_folder_division_access;

create policy "Members can view their division album access"
on public.album_folder_division_access
for select
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    join public.album_folders af
      on af.id = album_folder_division_access.folder_id
    where om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.organization_id = af.organization_id
      and om.division_id = album_folder_division_access.division_id
  )
);
