-- Receipt scanner: line items, assignments, participant shares, and atomic save RPC.
-- Run after existing migrations. Safe to re-run (drop policy if exists / create or replace).

-- Composite uniqueness on transactions for organization-scoped child FKs.
alter table public.transactions
  drop constraint if exists transactions_organization_id_id_key;

alter table public.transactions
  add constraint transactions_organization_id_id_key unique (organization_id, id);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  transaction_id uuid not null,
  merchant text not null default '',
  occurred_on date not null,
  subtotal bigint not null check (subtotal >= 0),
  tax bigint not null default 0 check (tax >= 0),
  service_charge bigint not null default 0 check (service_charge >= 0),
  grand_total bigint not null check (grand_total > 0),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (transaction_id),
  unique (organization_id, id),
  foreign key (organization_id, transaction_id)
    references public.transactions (organization_id, id) on delete cascade
);

create index if not exists receipts_organization_idx
  on public.receipts (organization_id, created_at desc);

create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  receipt_id uuid not null,
  name text not null default '',
  quantity integer not null check (quantity >= 1),
  unit_price bigint not null check (unit_price > 0),
  line_total bigint not null check (line_total > 0),
  sort_order integer not null check (sort_order > 0),
  unique (receipt_id, sort_order),
  unique (organization_id, id),
  foreign key (organization_id, receipt_id)
    references public.receipts (organization_id, id) on delete cascade
);

create index if not exists receipt_items_receipt_idx
  on public.receipt_items (receipt_id, sort_order);

create table if not exists public.receipt_item_assignments (
  organization_id uuid not null,
  receipt_item_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (receipt_item_id, user_id),
  foreign key (organization_id, receipt_item_id)
    references public.receipt_items (organization_id, id) on delete cascade
);

create index if not exists receipt_item_assignments_user_idx
  on public.receipt_item_assignments (organization_id, user_id);

create table if not exists public.receipt_participant_shares (
  organization_id uuid not null,
  receipt_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  items_subtotal bigint not null check (items_subtotal >= 0),
  tax_share bigint not null check (tax_share >= 0),
  service_share bigint not null check (service_share >= 0),
  total_share bigint not null check (total_share >= 0),
  primary key (receipt_id, user_id),
  foreign key (organization_id, receipt_id)
    references public.receipts (organization_id, id) on delete cascade
);

create index if not exists receipt_participant_shares_user_idx
  on public.receipt_participant_shares (organization_id, user_id);

alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.receipt_item_assignments enable row level security;
alter table public.receipt_participant_shares enable row level security;

drop policy if exists receipts_select_member on public.receipts;
create policy receipts_select_member
on public.receipts for select to authenticated
using (public.is_org_member(organization_id));

drop policy if exists receipt_items_select_member on public.receipt_items;
create policy receipt_items_select_member
on public.receipt_items for select to authenticated
using (public.is_org_member(organization_id));

drop policy if exists receipt_item_assignments_select_member on public.receipt_item_assignments;
create policy receipt_item_assignments_select_member
on public.receipt_item_assignments for select to authenticated
using (public.is_org_member(organization_id));

drop policy if exists receipt_participant_shares_select_member on public.receipt_participant_shares;
create policy receipt_participant_shares_select_member
on public.receipt_participant_shares for select to authenticated
using (public.is_org_member(organization_id));

revoke insert, update, delete on public.receipts from authenticated;
revoke insert, update, delete on public.receipt_items from authenticated;
revoke insert, update, delete on public.receipt_item_assignments from authenticated;
revoke insert, update, delete on public.receipt_participant_shares from authenticated;

grant select on public.receipts to authenticated;
grant select on public.receipt_items to authenticated;
grant select on public.receipt_item_assignments to authenticated;
grant select on public.receipt_participant_shares to authenticated;

drop trigger if exists receipts_set_updated_at on public.receipts;
create trigger receipts_set_updated_at
before update on public.receipts
for each row execute function public.set_updated_at();

create or replace function public.save_scanned_expense(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_merchant text;
  v_occurred_on date;
  v_description text;
  v_subtotal bigint;
  v_tax bigint;
  v_service bigint;
  v_grand bigint;
  v_transaction_id uuid;
  v_receipt_id uuid;
  v_item jsonb;
  v_item_id uuid;
  v_line_sum bigint := 0;
  v_share jsonb;
  v_share_items bigint := 0;
  v_share_tax bigint := 0;
  v_share_service bigint := 0;
  v_uid uuid;
  v_assignee uuid;
  v_items jsonb;
  v_shares jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in to save a scanned expense.';
  end if;

  v_org_id := (p_payload ->> 'organization_id')::uuid;
  if v_org_id is null then
    raise exception 'organization_id is required.';
  end if;

  if not (
    public.has_org_role(v_org_id, array['executive']::public.org_role[])
    or public.has_org_role(v_org_id, array['coordinator']::public.org_role[])
  ) then
    raise exception 'Only executives and coordinators can save scanned expenses.';
  end if;

  v_merchant := coalesce(nullif(btrim(p_payload ->> 'merchant'), ''), 'Receipt');
  v_occurred_on := (p_payload ->> 'occurred_on')::date;
  if v_occurred_on is null then
    raise exception 'occurred_on is required.';
  end if;
  v_description := coalesce(p_payload ->> 'description', '');

  v_subtotal := (p_payload ->> 'subtotal')::bigint;
  v_tax := coalesce((p_payload ->> 'tax')::bigint, 0);
  v_service := coalesce((p_payload ->> 'service_charge')::bigint, 0);
  v_grand := (p_payload ->> 'grand_total')::bigint;

  if v_subtotal is null or v_grand is null or v_grand <= 0 then
    raise exception 'Invalid receipt totals.';
  end if;

  if v_grand <> v_subtotal + v_tax + v_service then
    raise exception 'Grand total must equal subtotal plus tax and service charge.';
  end if;

  v_items := coalesce(p_payload -> 'items', '[]'::jsonb);
  v_shares := coalesce(p_payload -> 'participant_shares', '[]'::jsonb);

  if jsonb_array_length(v_items) = 0 then
    raise exception 'At least one receipt item is required.';
  end if;

  for v_item in select value from jsonb_array_elements(v_items)
  loop
    if (v_item ->> 'quantity')::int is null or (v_item ->> 'quantity')::int < 1 then
      raise exception 'Each item needs quantity at least 1.';
    end if;
    if (v_item ->> 'unit_price')::bigint is null or (v_item ->> 'unit_price')::bigint <= 0 then
      raise exception 'Each item needs a positive unit price.';
    end if;
    if (v_item ->> 'line_total')::bigint
      <> (v_item ->> 'quantity')::bigint * (v_item ->> 'unit_price')::bigint then
      raise exception 'Line total must equal quantity times unit price.';
    end if;
    v_line_sum := v_line_sum + (v_item ->> 'line_total')::bigint;

    for v_assignee in
      select jsonb_array_elements_text(coalesce(v_item -> 'assignee_user_ids', '[]'::jsonb))::uuid
    loop
      if not exists (
        select 1 from public.organization_members m
        where m.organization_id = v_org_id
          and m.user_id = v_assignee
          and m.status = 'active'
      ) then
        raise exception 'Assignee is not an active organization member.';
      end if;
    end loop;
  end loop;

  if v_line_sum <> v_subtotal then
    raise exception 'Subtotal must equal the sum of line totals.';
  end if;

  for v_share in select value from jsonb_array_elements(v_shares)
  loop
    v_uid := (v_share ->> 'user_id')::uuid;
    if v_uid is null then
      raise exception 'Each participant share needs user_id.';
    end if;
    if not exists (
      select 1 from public.organization_members m
      where m.organization_id = v_org_id
        and m.user_id = v_uid
        and m.status = 'active'
    ) then
      raise exception 'Share participant is not an active organization member.';
    end if;
    if (v_share ->> 'total_share')::bigint <>
      (v_share ->> 'items_subtotal')::bigint
      + (v_share ->> 'tax_share')::bigint
      + (v_share ->> 'service_share')::bigint then
      raise exception 'Each participant total must equal items plus tax and service shares.';
    end if;
    v_share_items := v_share_items + (v_share ->> 'items_subtotal')::bigint;
    v_share_tax := v_share_tax + (v_share ->> 'tax_share')::bigint;
    v_share_service := v_share_service + (v_share ->> 'service_share')::bigint;
  end loop;

  if jsonb_array_length(v_shares) > 0 and (
    v_share_tax > v_tax or v_share_service > v_service
  ) then
    raise exception 'Participant tax or service shares exceed receipt tax or service charge.';
  end if;

  -- Shares may be empty when nothing is assigned; tax/service then stay on the org (no rows).

  insert into public.transactions (
    organization_id,
    type,
    amount,
    occurred_on,
    source_or_category,
    description,
    status,
    submitted_by
  )
  values (
    v_org_id,
    'expense',
    v_grand,
    v_occurred_on,
    v_merchant,
    v_description,
    'pending',
    auth.uid()
  )
  returning id into v_transaction_id;

  insert into public.receipts (
    organization_id,
    transaction_id,
    merchant,
    occurred_on,
    subtotal,
    tax,
    service_charge,
    grand_total,
    created_by
  )
  values (
    v_org_id,
    v_transaction_id,
    v_merchant,
    v_occurred_on,
    v_subtotal,
    v_tax,
    v_service,
    v_grand,
    auth.uid()
  )
  returning id into v_receipt_id;

  for v_item in select value from jsonb_array_elements(v_items)
  loop
    insert into public.receipt_items (
      organization_id,
      receipt_id,
      name,
      quantity,
      unit_price,
      line_total,
      sort_order
    )
    values (
      v_org_id,
      v_receipt_id,
      coalesce(v_item ->> 'name', ''),
      (v_item ->> 'quantity')::int,
      (v_item ->> 'unit_price')::bigint,
      (v_item ->> 'line_total')::bigint,
      (v_item ->> 'sort_order')::int
    )
    returning id into v_item_id;

    for v_assignee in
      select jsonb_array_elements_text(coalesce(v_item -> 'assignee_user_ids', '[]'::jsonb))::uuid
    loop
      insert into public.receipt_item_assignments (
        organization_id,
        receipt_item_id,
        user_id
      )
      values (v_org_id, v_item_id, v_assignee);
    end loop;
  end loop;

  for v_share in select value from jsonb_array_elements(v_shares)
  loop
    insert into public.receipt_participant_shares (
      organization_id,
      receipt_id,
      user_id,
      items_subtotal,
      tax_share,
      service_share,
      total_share
    )
    values (
      v_org_id,
      v_receipt_id,
      (v_share ->> 'user_id')::uuid,
      (v_share ->> 'items_subtotal')::bigint,
      (v_share ->> 'tax_share')::bigint,
      (v_share ->> 'service_share')::bigint,
      (v_share ->> 'total_share')::bigint
    );
  end loop;

  return v_transaction_id;
exception
  when others then
    raise;
end;
$$;

revoke all on function public.save_scanned_expense(jsonb) from public;
grant execute on function public.save_scanned_expense(jsonb) to authenticated;