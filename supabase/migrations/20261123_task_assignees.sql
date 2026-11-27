-- Task dengan banyak penerima, bisa lintas divisi -- LANGKAH 1: DATABASE (hanya menambah)
--
-- Keputusan kelompok:
--  * satu task bisa punya banyak penerima (dipilih per orang dan/atau satu divisi sekaligus)
--  * task bisa mencakup 2 divisi atau lebih
--  * status/progres PER ORANG; task selesai kalau semua penerima selesai
--  * memilih satu divisi sekaligus bersifat OTOMATIS: anggota yang masuk belakangan ikut dapat
--
-- Aturan yang dipakai (silakan dikoreksi tim kalau berbeda dengan maksudnya):
--  1. Executive boleh membuat task untuk divisi mana pun, termasuk lintas divisi.
--     Coordinator hanya untuk divisinya sendiri (divisi utama task).
--  2. Divisi yang ikut serta dicatat di task_divisions. include_all = true berarti SELURUH
--     divisi itu penerima (otomatis, termasuk anggota baru); false berarti divisi ikut dalam
--     cakupan tapi penerimanya dipilih per orang.
--  3. Penerima harus anggota aktif (member ATAU coordinator) dari salah satu divisi dalam cakupan.
--  4. Anggota baru divisi (include_all) otomatis jadi penerima task yang BELUM selesai.
--     Task yang sudah completed tidak dibuka lagi.
--  5. Anggota yang keluar dari divisi otomatis dilepas dari task yang belum ia mulai (pending).
--     Task yang sedang/sudah ia kerjakan tetap tercatat.
--  6. Kolom lama tasks.assignee_user_id TIDAK dihapus; aplikasi lama tetap jalan.
--
-- URUTAN: jalankan SETELAH 20261118_task_notifications.sql dan 20261121_*.sql.
-- Aman dijalankan ulang.

-- ============ 1. Tabel ============
create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null,
  division_id uuid not null,                 -- divisi si penerima
  via_division_id uuid,                      -- terisi kalau penerima ini datang dari "pilih seluruh divisi"
  status public.task_status not null default 'pending',
  progress_update text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create index if not exists task_assignees_user_idx on public.task_assignees (user_id);
create index if not exists task_assignees_org_division_idx
  on public.task_assignees (organization_id, division_id);
create index if not exists task_assignees_via_division_idx
  on public.task_assignees (via_division_id) where via_division_id is not null;

create table if not exists public.task_divisions (
  task_id uuid not null references public.tasks (id) on delete cascade,
  division_id uuid not null,
  organization_id uuid not null,
  include_all boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (task_id, division_id),
  foreign key (organization_id, division_id)
    references public.divisions (organization_id, id) on delete cascade
);

create index if not exists task_divisions_division_idx
  on public.task_divisions (organization_id, division_id) where include_all;

alter table public.task_assignees enable row level security;
alter table public.task_divisions enable row level security;

-- ============ 2. Fungsi bantu (security definer supaya tidak rekursif) ============
create or replace function public.is_task_assignee(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.task_assignees ta
    where ta.task_id = target_task_id and ta.user_id = auth.uid()
  );
$$;

-- Executive organisasi, atau coordinator divisi UTAMA task.
create or replace function public.can_manage_task(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t
    where t.id = target_task_id
      and (
        public.has_org_role(t.organization_id, array['executive']::public.org_role[])
        or public.has_division_role(t.organization_id, t.division_id, array['coordinator']::public.org_role[])
      )
  );
$$;

-- Coordinator dari salah satu divisi yang ikut dalam task (boleh melihat).
create or replace function public.is_task_division_coordinator(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.task_divisions td
    where td.task_id = target_task_id
      and public.has_division_role(td.organization_id, td.division_id, array['coordinator']::public.org_role[])
  );
$$;

revoke all on function public.is_task_assignee(uuid) from public;
revoke all on function public.can_manage_task(uuid) from public;
revoke all on function public.is_task_division_coordinator(uuid) from public;
grant execute on function public.is_task_assignee(uuid) to authenticated;
grant execute on function public.can_manage_task(uuid) to authenticated;
grant execute on function public.is_task_division_coordinator(uuid) to authenticated;

-- ============ 3. Validasi task_divisions (sebelum INSERT) ============
create or replace function public.prepare_task_division_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.tasks where id = new.task_id;
  if v_org is null then
    raise exception 'Task not found.';
  end if;
  new.organization_id := v_org;
  return new;
end;
$$;

-- Setiap task otomatis mencakup divisi utamanya.
create or replace function public.ensure_task_primary_division()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.task_divisions (task_id, division_id, organization_id, include_all)
  values (new.id, new.division_id, new.organization_id, false)
  on conflict (task_id, division_id) do nothing;
  return null;
end;
$$;

-- Memilih "seluruh divisi" -> semua anggota aktifnya jadi penerima.
create or replace function public.expand_task_division()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.include_all then
    insert into public.task_assignees (task_id, user_id, organization_id, division_id, via_division_id)
    select new.task_id, m.user_id, m.organization_id, m.division_id, new.division_id
    from public.organization_members m
    where m.organization_id = new.organization_id
      and m.division_id = new.division_id
      and m.role in ('member', 'coordinator')
      and m.status = 'active'
    on conflict (task_id, user_id) do nothing;
  end if;
  return null;
end;
$$;

-- ============ 4. Validasi penerima (sebelum INSERT) ============
create or replace function public.validate_task_assignee_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks%rowtype;
  v_division uuid;
begin
  select * into v_task from public.tasks where id = new.task_id;
  if not found then
    raise exception 'Task not found.';
  end if;

  select m.division_id into v_division
  from public.organization_members m
  where m.organization_id = v_task.organization_id
    and m.user_id = new.user_id
    and m.role in ('member', 'coordinator')
    and m.status = 'active'
    and m.division_id is not null
  limit 1;

  if v_division is null then
    raise exception 'Tasks can only be assigned to active members or coordinators of a division.';
  end if;

  if v_division <> v_task.division_id and not exists (
    select 1 from public.task_divisions td
    where td.task_id = new.task_id and td.division_id = v_division
  ) then
    raise exception 'That person belongs to a division that is not part of this task.';
  end if;

  -- Diisi dari data, tidak bisa dipalsukan dari luar.
  new.organization_id := v_task.organization_id;
  new.division_id := v_division;
  return new;
end;
$$;

create or replace function public.touch_task_assignee()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============ 5. Status task dihitung dari semua penerima ============
create or replace function public.sync_task_status_from_assignees()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_id uuid := coalesce(new.task_id, old.task_id);
  v_total integer;
  v_done integer;
  v_pending integer;
  v_status public.task_status;
begin
  select count(*),
         count(*) filter (where status = 'completed'),
         count(*) filter (where status = 'pending')
  into v_total, v_done, v_pending
  from public.task_assignees
  where task_id = v_task_id;

  if v_total = 0 then
    return null;
  end if;

  v_status := case
    when v_done = v_total then 'completed'::public.task_status
    when v_pending = v_total then 'pending'::public.task_status
    else 'ongoing'::public.task_status
  end;

  update public.tasks set status = v_status
  where id = v_task_id and status is distinct from v_status;
  return null;
end;
$$;

-- ============ 6. Notifikasi ============
create or replace function public.notify_task_assignee_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_created_by uuid;
begin
  select title, created_by into v_title, v_created_by from public.tasks where id = new.task_id;

  -- Jangan kabari orang yang menugaskan dirinya sendiri. Anggota yang masuk divisi sendiri
  -- (otomatis dapat task) tetap dikabari.
  if new.user_id is not distinct from auth.uid()
     and (new.via_division_id is null or v_created_by is not distinct from auth.uid()) then
    return new;
  end if;

  insert into public.notifications (
    organization_id, user_id, notification_type, title, body, data
  )
  values (
    new.organization_id,
    new.user_id,
    'task_assigned',
    'New task: ' || coalesce(v_title, ''),
    'A task was assigned to you.',
    jsonb_build_object('task_id', new.task_id)
  );
  return new;
end;
$$;

-- Versi baru notify_task_activity (mengganti versi di 20261118).
create or replace function public.notify_task_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    return new;
  end if;

  if new.title is distinct from old.title
     or new.due_at is distinct from old.due_at
     or new.priority is distinct from old.priority then
    insert into public.notifications (
      organization_id, user_id, notification_type, title, body, data
    )
    select
      new.organization_id,
      ta.user_id,
      'task_updated',
      'Task updated: ' || new.title,
      'The details of a task assigned to you were changed.',
      jsonb_build_object('task_id', new.id)
    from public.task_assignees ta
    where ta.task_id = new.id
      and ta.user_id is distinct from v_actor;
  end if;

  if new.status is distinct from old.status then
    insert into public.notifications (
      organization_id, user_id, notification_type, title, body, data
    )
    select
      new.organization_id,
      r.user_id,
      'task_status_changed',
      'Task ' || new.status::text || ': ' || new.title,
      'The status changed from ' || old.status::text || ' to ' || new.status::text || '.',
      jsonb_build_object('task_id', new.id)
    from (
      select new.created_by as user_id
      union
      select m.user_id
      from public.organization_members m
      where m.organization_id = new.organization_id
        and m.role = 'coordinator'
        and m.status = 'active'
        and (
          m.division_id = new.division_id
          or m.division_id in (select td.division_id from public.task_divisions td where td.task_id = new.id)
        )
    ) r
    where r.user_id is not null
      and r.user_id is distinct from v_actor;
  end if;

  return new;
end;
$$;

-- ============ 7. Anggota baru / keluar / pindah divisi ============
create or replace function public.sync_member_task_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Keluar dari divisi (pindah, nonaktif, atau bukan member/coordinator lagi):
  -- lepas dari task yang belum ia mulai (pending) yang datang dari "seluruh divisi".
  if tg_op = 'UPDATE'
     and old.division_id is not null
     and (new.division_id is distinct from old.division_id
          or new.status <> 'active'
          or new.role not in ('member', 'coordinator')) then
    delete from public.task_assignees
    where user_id = new.user_id
      and organization_id = new.organization_id
      and via_division_id = old.division_id
      and status = 'pending';
  end if;

  -- Masuk/pindah ke divisi: otomatis jadi penerima task "seluruh divisi" yang BELUM selesai.
  if new.status = 'active'
     and new.role in ('member', 'coordinator')
     and new.division_id is not null
     and (tg_op = 'INSERT'
          or old.division_id is distinct from new.division_id
          or old.status is distinct from new.status
          or old.role is distinct from new.role) then
    insert into public.task_assignees (task_id, user_id, organization_id, division_id, via_division_id)
    select td.task_id, new.user_id, new.organization_id, new.division_id, new.division_id
    from public.task_divisions td
    join public.tasks t on t.id = td.task_id
    where td.organization_id = new.organization_id
      and td.division_id = new.division_id
      and td.include_all
      and t.status <> 'completed'
    on conflict (task_id, user_id) do nothing;
  end if;
  return null;
end;
$$;

-- ============ 8. Peralihan: kolom lama tasks.assignee_user_id tetap berfungsi ============
create or replace function public.sync_legacy_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.assignee_user_id is not null
     and old.assignee_user_id is distinct from new.assignee_user_id then
    delete from public.task_assignees
    where task_id = new.id and user_id = old.assignee_user_id and via_division_id is null;
  end if;

  if new.assignee_user_id is not null then
    insert into public.task_assignees (task_id, user_id, organization_id, division_id, status, progress_update)
    values (new.id, new.assignee_user_id, new.organization_id, new.division_id, new.status, new.progress_update)
    on conflict (task_id, user_id) do nothing;
  end if;
  return null;
end;
$$;

-- Aplikasi lama mengubah status/progres langsung di tasks. Kalau task hanya punya SATU
-- penerima, perubahan itu disalin ke baris penerimanya.
create or replace function public.mirror_task_progress_to_single_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.task_assignees where task_id = new.id) = 1 then
    update public.task_assignees
    set status = new.status, progress_update = new.progress_update
    where task_id = new.id
      and (status is distinct from new.status
           or progress_update is distinct from new.progress_update);
  end if;
  return null;
end;
$$;

-- ============ 9. Salin data lama (SEBELUM trigger validasi/notifikasi dipasang, supaya
--                data lama tidak ditolak dan tidak ada notifikasi palsu) ============
insert into public.task_divisions (task_id, division_id, organization_id, include_all)
select t.id, t.division_id, t.organization_id, false
from public.tasks t
on conflict (task_id, division_id) do nothing;

insert into public.task_assignees (task_id, user_id, organization_id, division_id, status, progress_update)
select t.id, t.assignee_user_id, t.organization_id, t.division_id, t.status, t.progress_update
from public.tasks t
where t.assignee_user_id is not null
  and not exists (
    select 1 from public.task_assignees ta
    where ta.task_id = t.id and ta.user_id = t.assignee_user_id
  );

-- ============ 10. Pasang trigger ============
drop trigger if exists task_divisions_prepare on public.task_divisions;
create trigger task_divisions_prepare
before insert on public.task_divisions
for each row execute function public.prepare_task_division_row();

drop trigger if exists task_divisions_expand on public.task_divisions;
create trigger task_divisions_expand
after insert or update of include_all on public.task_divisions
for each row execute function public.expand_task_division();

drop trigger if exists tasks_ensure_primary_division on public.tasks;
create trigger tasks_ensure_primary_division
after insert on public.tasks
for each row execute function public.ensure_task_primary_division();

drop trigger if exists task_assignees_validate on public.task_assignees;
create trigger task_assignees_validate
before insert on public.task_assignees
for each row execute function public.validate_task_assignee_row();

drop trigger if exists task_assignees_touch on public.task_assignees;
create trigger task_assignees_touch
before update on public.task_assignees
for each row execute function public.touch_task_assignee();

drop trigger if exists task_assignees_sync_status on public.task_assignees;
create trigger task_assignees_sync_status
after insert or delete or update of status on public.task_assignees
for each row execute function public.sync_task_status_from_assignees();

drop trigger if exists task_assignees_notify_added on public.task_assignees;
create trigger task_assignees_notify_added
after insert on public.task_assignees
for each row execute function public.notify_task_assignee_added();

drop trigger if exists tasks_sync_legacy_assignee on public.tasks;
create trigger tasks_sync_legacy_assignee
after insert or update of assignee_user_id on public.tasks
for each row
when (pg_trigger_depth() = 0)
execute function public.sync_legacy_task_assignee();

drop trigger if exists tasks_mirror_progress on public.tasks;
create trigger tasks_mirror_progress
after update of status, progress_update on public.tasks
for each row
when (pg_trigger_depth() = 0)
execute function public.mirror_task_progress_to_single_assignee();

drop trigger if exists org_members_assign_tasks on public.organization_members;
drop trigger if exists org_members_unassign_tasks on public.organization_members;
drop trigger if exists org_members_sync_tasks on public.organization_members;
create trigger org_members_sync_tasks
after insert or update of division_id, status, role on public.organization_members
for each row execute function public.sync_member_task_assignments();

-- ============ 11. Aturan akses ============
-- task_assignees
drop policy if exists task_assignees_select on public.task_assignees;
create policy task_assignees_select
on public.task_assignees for select to authenticated
using (
  public.can_manage_task(task_id)
  or public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
  or user_id = auth.uid()
  or public.is_task_assignee(task_id)
);

drop policy if exists task_assignees_insert on public.task_assignees;
create policy task_assignees_insert
on public.task_assignees for insert to authenticated
with check (public.can_manage_task(task_id));

drop policy if exists task_assignees_update on public.task_assignees;
create policy task_assignees_update
on public.task_assignees for update to authenticated
using (public.can_manage_task(task_id) or user_id = auth.uid())
with check (public.can_manage_task(task_id) or user_id = auth.uid());

drop policy if exists task_assignees_delete on public.task_assignees;
create policy task_assignees_delete
on public.task_assignees for delete to authenticated
using (public.can_manage_task(task_id));

revoke all on public.task_assignees from anon, authenticated;
grant select, delete on public.task_assignees to authenticated;
grant insert (task_id, user_id) on public.task_assignees to authenticated;
grant update (status, progress_update) on public.task_assignees to authenticated;

-- task_divisions: executive bebas; coordinator hanya untuk divisi UTAMA task miliknya.
drop policy if exists task_divisions_select on public.task_divisions;
create policy task_divisions_select
on public.task_divisions for select to authenticated
using (
  public.can_manage_task(task_id)
  or public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
  or public.is_task_assignee(task_id)
);

drop policy if exists task_divisions_insert on public.task_divisions;
create policy task_divisions_insert
on public.task_divisions for insert to authenticated
with check (
  public.has_org_role(organization_id, array['executive']::public.org_role[])
  or (
    public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
    and exists (select 1 from public.tasks t where t.id = task_id and t.division_id = division_id)
  )
);

drop policy if exists task_divisions_update on public.task_divisions;
create policy task_divisions_update
on public.task_divisions for update to authenticated
using (
  public.has_org_role(organization_id, array['executive']::public.org_role[])
  or (
    public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
    and exists (select 1 from public.tasks t where t.id = task_id and t.division_id = division_id)
  )
)
with check (
  public.has_org_role(organization_id, array['executive']::public.org_role[])
  or (
    public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
    and exists (select 1 from public.tasks t where t.id = task_id and t.division_id = division_id)
  )
);

drop policy if exists task_divisions_delete on public.task_divisions;
create policy task_divisions_delete
on public.task_divisions for delete to authenticated
using (
  public.has_org_role(organization_id, array['executive']::public.org_role[])
  or (
    public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
    and exists (select 1 from public.tasks t where t.id = task_id and t.division_id = division_id)
  )
);

revoke all on public.task_divisions from anon, authenticated;
grant select, delete on public.task_divisions to authenticated;
grant insert (task_id, division_id, include_all) on public.task_divisions to authenticated;
grant update (include_all) on public.task_divisions to authenticated;

-- tasks: penerima dan coordinator divisi yang ikut juga boleh MELIHAT. Aturan lama dipertahankan.
drop policy if exists tasks_select_executive_or_division_coordinator on public.tasks;
create policy tasks_select_executive_or_division_coordinator
on public.tasks for select to authenticated
using (
  public.has_org_role(organization_id, array['executive']::public.org_role[])
  or public.has_division_role(
    organization_id,
    division_id,
    array['coordinator']::public.org_role[]
  )
  or (
    assignee_user_id = auth.uid()
    and public.has_division_role(
      organization_id,
      division_id,
      array['member']::public.org_role[]
    )
  )
  or public.is_task_assignee(id)
  or public.is_task_division_coordinator(id)
);

-- ============ PEMBATALAN (jalankan HANYA kalau perlu kembali ke kondisi sebelumnya) ============
-- drop trigger if exists org_members_sync_tasks on public.organization_members;
-- drop trigger if exists tasks_sync_legacy_assignee on public.tasks;
-- drop trigger if exists tasks_mirror_progress on public.tasks;
-- drop trigger if exists tasks_ensure_primary_division on public.tasks;
-- drop policy if exists tasks_select_executive_or_division_coordinator on public.tasks;
-- create policy tasks_select_executive_or_division_coordinator
-- on public.tasks for select to authenticated
-- using (
--   public.has_org_role(organization_id, array['executive']::public.org_role[])
--   or public.has_division_role(organization_id, division_id, array['coordinator']::public.org_role[])
--   or (assignee_user_id = auth.uid()
--       and public.has_division_role(organization_id, division_id, array['member']::public.org_role[]))
-- );
-- drop table if exists public.task_assignees;
-- drop table if exists public.task_divisions;
-- Lalu jalankan ulang isi 20261118_task_notifications.sql untuk mengembalikan fungsi notifikasi lama.