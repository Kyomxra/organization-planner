-- Fix album storage DELETE policy: join folder by object path segments, not folder display name.

drop policy if exists "Executives and coordinators can delete album files" on storage.objects;

create policy "Executives and coordinators can delete album files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'organization-albums'
  and exists (
    select 1
    from public.organization_members om
    join public.album_folders af
      on af.id::text = (storage.foldername(objects.name))[2]
     and af.organization_id::text = (storage.foldername(objects.name))[1]
    where om.organization_id::text = (storage.foldername(objects.name))[1]
      and om.user_id = (select auth.uid())
      and om.status = 'active'
      and af.organization_id = om.organization_id
      and (
        om.role = 'executive'::public.org_role
        or (
          om.role = 'coordinator'::public.org_role
          and af.division_id is not null
          and af.division_id = om.division_id
        )
      )
  )
);