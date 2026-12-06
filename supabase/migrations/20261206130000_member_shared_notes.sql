-- Some deployments use only the scoped notes SELECT policy, which omits Members.
create policy notes_select_shared_with_members
on public.notes for select to authenticated
using (
  share_with_all_members
  and not is_member_private
  and public.has_org_role(organization_id, array['member']::public.org_role[])
);
