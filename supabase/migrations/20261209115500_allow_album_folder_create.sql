-- Folder create uses insert ... returning. can_view_album_folder reads album_folders
-- again and cannot see the row still being inserted, so create always failed.
-- Check the inserted row directly. Access-row policies must not join
-- album_folders, or the two policies call each other forever.

create or replace function public.album_folder_organization_id(p_folder_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select af.organization_id
  from public.album_folders af
  where af.id = p_folder_id
    and exists (
      select 1
      from public.organization_members om
      where om.organization_id = af.organization_id
        and om.user_id = (select auth.uid())
        and om.status = 'active'::public.member_status
    );
$$;

revoke all on function public.album_folder_organization_id(uuid) from public;
grant execute on function public.album_folder_organization_id(uuid) to authenticated;

create or replace function public.can_view_album_folder(p_folder_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.album_folders af
    join public.organization_members om
      on om.organization_id = af.organization_id
    where af.id = p_folder_id
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and (
        om.role::text = 'executive'
        or af.access_control_enabled = false
        or (
          om.role::text = 'coordinator'
          and af.created_by = om.user_id
          and af.division_id is not null
          and af.division_id = om.division_id
        )
        or exists (
          select 1
          from public.album_folder_division_access da
          where da.folder_id = af.id
            and da.division_id = om.division_id
            and da.access_level in ('view_only', 'can_edit')
        )
      )
  );
$$;

drop policy if exists "Executives can view album folder access"
  on public.album_folder_division_access;
drop policy if exists "Members can view their division album access"
  on public.album_folder_division_access;

create policy "Executives can view album folder access"
on public.album_folder_division_access
for select
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.role = 'executive'::public.org_role
  )
);

create policy "Members can view their division album access"
on public.album_folder_division_access
for select
to authenticated
using (
  exists (
    select 1
    from public.organization_members om
    where om.organization_id = public.album_folder_organization_id(album_folder_division_access.folder_id)
      and om.user_id = (select auth.uid())
      and om.status = 'active'::public.member_status
      and om.division_id = album_folder_division_access.division_id
  )
);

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
