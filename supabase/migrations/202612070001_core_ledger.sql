-- Core ledger: all stored amounts are integer pesewas.
create extension if not exists pgcrypto;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null check (kind in ('cash', 'momo', 'bank', 'susu', 'other')),
  opening_pesewas bigint not null,
  opening_date date not null,
  access_note text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'transfer', 'adjustment', 'reversal')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  financial_date date not null,
  category text,
  note text,
  source text not null default 'manual',
  reversal_of uuid references public.ledger_transactions(id),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.account_effects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  transaction_id uuid not null,
  account_id uuid not null,
  signed_pesewas bigint not null check (signed_pesewas <> 0),
  foreign key (transaction_id, user_id) references public.ledger_transactions(id, user_id),
  foreign key (account_id, user_id) references public.accounts(id, user_id)
);

create table public.command_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  command_type text not null,
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

create index accounts_by_owner on public.accounts(user_id, created_at);
create index ledger_by_owner_date on public.ledger_transactions(user_id, financial_date desc, id);
create index effects_by_owner_account on public.account_effects(user_id, account_id);

alter table public.accounts enable row level security;
alter table public.ledger_transactions enable row level security;
alter table public.account_effects enable row level security;
alter table public.command_receipts enable row level security;

create policy accounts_select on public.accounts for select to authenticated using (user_id = (select auth.uid()));
create policy transactions_select on public.ledger_transactions for select to authenticated using (user_id = (select auth.uid()));
create policy effects_select on public.account_effects for select to authenticated using (user_id = (select auth.uid()));
create policy receipts_select on public.command_receipts for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.accounts, public.ledger_transactions, public.account_effects, public.command_receipts from anon, authenticated;
grant select on public.accounts, public.ledger_transactions, public.account_effects, public.command_receipts to authenticated;

create view public.account_balances with (security_invoker = true) as
select a.id, a.user_id, a.name, a.kind, a.opening_pesewas,
       a.opening_pesewas + coalesce(sum(e.signed_pesewas), 0)::bigint as balance_pesewas,
       a.archived_at
from public.accounts a
left join public.account_effects e on e.account_id = a.id and e.user_id = a.user_id
group by a.id;
grant select on public.account_balances to authenticated;

create function public.create_account(
  p_request_id uuid, p_name text, p_kind text, p_opening_pesewas bigint, p_opening_date date, p_access_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result uuid;
begin
  if v_user is null then raise exception 'unauthenticated'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text || p_request_id::text, 0));
  select result_id into v_result from public.command_receipts where user_id = v_user and request_id = p_request_id and command_type = 'create_account';
  if found then return v_result; end if;
  if exists (select 1 from public.command_receipts where user_id = v_user and request_id = p_request_id) then raise exception 'request_id_reused'; end if;
  insert into public.accounts(user_id, name, kind, opening_pesewas, opening_date, access_note)
  values (v_user, trim(p_name), p_kind, p_opening_pesewas, p_opening_date, p_access_note) returning id into v_result;
  insert into public.command_receipts(user_id, request_id, command_type, result_id) values (v_user, p_request_id, 'create_account', v_result);
  return v_result;
end $$;

create function public.post_transaction(
  p_request_id uuid, p_kind text, p_amount_pesewas bigint, p_financial_date date,
  p_account_id uuid, p_destination_id uuid default null, p_category text default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result uuid;
begin
  if v_user is null then raise exception 'unauthenticated'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text || p_request_id::text, 0));
  select result_id into v_result from public.command_receipts where user_id = v_user and request_id = p_request_id and command_type = 'post_transaction';
  if found then return v_result; end if;
  if exists (select 1 from public.command_receipts where user_id = v_user and request_id = p_request_id) then raise exception 'request_id_reused'; end if;
  if p_kind not in ('income', 'expense', 'transfer') or p_amount_pesewas <= 0 then raise exception 'invalid_transaction'; end if;
  if not exists (select 1 from public.accounts where id = p_account_id and user_id = v_user and archived_at is null) then raise exception 'account_unavailable'; end if;
  if p_kind = 'transfer' then
    if p_destination_id is null or p_destination_id = p_account_id or not exists
       (select 1 from public.accounts where id = p_destination_id and user_id = v_user and archived_at is null)
    then raise exception 'destination_unavailable'; end if;
  elsif p_destination_id is not null then raise exception 'unexpected_destination'; end if;
  insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note)
  values (v_user, p_kind, p_amount_pesewas, p_financial_date, p_category, p_note) returning id into v_result;
  insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
  values (v_user, v_result, p_account_id, case when p_kind = 'income' then p_amount_pesewas else -p_amount_pesewas end);
  if p_kind = 'transfer' then
    insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
    values (v_user, v_result, p_destination_id, p_amount_pesewas);
  end if;
  insert into public.command_receipts(user_id, request_id, command_type, result_id) values (v_user, p_request_id, 'post_transaction', v_result);
  return v_result;
end $$;

revoke all on function public.create_account(uuid,text,text,bigint,date,text) from public, anon;
revoke all on function public.post_transaction(uuid,text,bigint,date,uuid,uuid,text,text) from public, anon;
grant execute on function public.create_account(uuid,text,text,bigint,date,text) to authenticated;
grant execute on function public.post_transaction(uuid,text,bigint,date,uuid,uuid,text,text) to authenticated;
