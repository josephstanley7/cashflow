-- Cashflow core ledger schema for Neon Lakebase Postgres (amounts stored as integer pesewas).
create extension if not exists pgcrypto;

create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null check (kind in ('cash', 'momo', 'bank', 'susu', 'other')),
  opening_pesewas bigint not null,
  opening_date date not null default current_date,
  access_note text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'transfer', 'adjustment', 'reversal')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  financial_date date not null,
  category text,
  note text,
  source text not null default 'manual' check (source in ('manual', 'import', 'commitment', 'reconciliation')),
  reversal_of uuid references public.ledger_transactions(id),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.account_effects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  transaction_id uuid not null,
  account_id uuid not null,
  signed_pesewas bigint not null check (signed_pesewas <> 0),
  foreign key (transaction_id, user_id) references public.ledger_transactions(id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts(id, user_id) on delete cascade
);

create table if not exists public.commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  kind text not null check (kind in ('bill', 'debt', 'expected_income')),
  title text not null check (length(trim(title)) between 1 and 120),
  counterparty text,
  amount_pesewas bigint not null check (amount_pesewas > 0),
  interest_pesewas bigint not null default 0 check (interest_pesewas >= 0),
  interest_mode text check (interest_mode in ('once', 'per_repayment')),
  due_date date not null,
  recurrence text not null default 'once' check (recurrence in ('once', 'monthly', 'termly', 'flexible')),
  default_account_id uuid references public.accounts(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'received', 'dismissed')),
  resolved_transaction_id uuid references public.ledger_transactions(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.import_candidates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  batch_id uuid not null,
  filename text not null,
  title text not null check (length(trim(title)) between 1 and 160),
  kind text not null check (kind in ('income', 'expense')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  financial_date date not null,
  category text,
  possible_duplicate boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'skipped')),
  posted_transaction_id uuid references public.ledger_transactions(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  observed_pesewas bigint not null,
  recorded_pesewas bigint not null,
  difference_pesewas bigint not null,
  adjustment_transaction_id uuid references public.ledger_transactions(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.command_receipts (
  user_id uuid not null references public.app_users(id) on delete cascade,
  request_id uuid not null,
  command_type text not null,
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

create index if not exists accounts_by_owner on public.accounts(user_id, created_at);
create index if not exists ledger_by_owner_date on public.ledger_transactions(user_id, financial_date desc, created_at desc);
create index if not exists effects_by_owner_account on public.account_effects(user_id, account_id);
create index if not exists commitments_by_owner_status on public.commitments(user_id, status, due_date);
create index if not exists imports_by_owner_batch on public.import_candidates(user_id, batch_id, status);

create or replace view public.account_balances as
select
  a.id,
  a.user_id,
  a.name,
  a.kind,
  a.opening_pesewas,
  (a.opening_pesewas + coalesce(sum(e.signed_pesewas), 0))::bigint as balance_pesewas,
  a.access_note,
  a.archived_at,
  a.created_at
from public.accounts a
left join public.account_effects e on e.account_id = a.id and e.user_id = a.user_id
group by a.id;
