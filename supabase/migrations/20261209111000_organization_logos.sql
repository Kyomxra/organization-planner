-- Private logos for organizations.
-- Bucket: organization-logos (5 MB, jpeg/png/webp/gif).
-- Path: {organization_id}/logo.{jpg|jpeg|png|webp|gif}
-- Read: active members. Write: executives. The creator is an executive
-- as soon as the organization row exists, so the create screen can upload next.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-logos',
  'organization-logos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.organization_logo_organization_id(object_name text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select case
    when (storage.foldername(object_name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      and storage.filename(object_name) ~ '^logo\.(jpg|jpeg|png|webp|gif)$'
      and coalesce(array_length(storage.foldername(object_name), 1), 0) = 1
    then (storage.foldername(object_name))[1]::uuid
    else null
  end;
$$;

revoke all on function public.organization_logo_organization_id(text) from public;
grant execute on function public.organization_logo_organization_id(text) to authenticated;

drop policy if exists "Members can view organization logos" on storage.objects;
drop policy if exists "Executives can upload organization logos" on storage.objects;
drop policy if exists "Executives can replace organization logos" on storage.objects;
drop policy if exists "Executives can delete organization logos" on storage.objects;

create policy "Members can view organization logos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'organization-logos'
  and public.is_org_member(public.organization_logo_organization_id(name))
);

create policy "Executives can upload organization logos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'organization-logos'
  and public.has_org_role(
    public.organization_logo_organization_id(name),
    array['executive']::public.org_role[]
  )
);

create policy "Executives can replace organization logos"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'organization-logos'
  and public.has_org_role(
    public.organization_logo_organization_id(name),
    array['executive']::public.org_role[]
  )
)
with check (
  bucket_id = 'organization-logos'
  and public.has_org_role(
    public.organization_logo_organization_id(name),
    array['executive']::public.org_role[]
  )
);

create policy "Executives can delete organization logos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'organization-logos'
  and public.has_org_role(
    public.organization_logo_organization_id(name),
    array['executive']::public.org_role[]
  )
);
