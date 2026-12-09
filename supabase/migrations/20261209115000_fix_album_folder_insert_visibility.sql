-- The inline select policy joined album_folder_division_access, whose policies
-- join album_folders again, which recurses. Restore the security-definer
-- function, and mark it volatile so insert ... returning can see the new row.
-- A stable lookup cannot see the row being inserted, which rejected every create.

create or replace function public.can_view_album_folder(p_folder_id uuid)
returns boolean
language sql
volatile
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

revoke all on function public.can_view_album_folder(uuid) from public;
grant execute on function public.can_view_album_folder(uuid) to authenticated;

drop policy if exists "Members can view permitted album folders" on public.album_folders;

create policy "Members can view permitted album folders"
on public.album_folders
for select
to authenticated
using (public.can_view_album_folder(id));
