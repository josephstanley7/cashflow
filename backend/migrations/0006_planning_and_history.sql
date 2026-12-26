alter table public.commitments
  add column if not exists debt_direction text not null default 'i_owe'
    check (debt_direction in ('i_owe', 'owed_to_me')),
  add column if not exists series_id uuid,
  add column if not exists anchor_day integer check (anchor_day between 1 and 31),
  add column if not exists series_stopped boolean not null default false,
  add column if not exists loan_transaction_id uuid references public.ledger_transactions(id),
  add column if not exists term_months integer not null default 3 check (term_months between 1 and 12);

alter table public.commitments drop constraint if exists commitments_amount_pesewas_check;
alter table public.commitments add constraint commitments_amount_pesewas_check check (amount_pesewas >= 0);

update public.commitments
set series_id = gen_random_uuid(), anchor_day = extract(day from due_date)::integer
where recurrence in ('monthly', 'termly') and status = 'pending' and series_id is null;

create unique index if not exists commitment_series_occurrence
  on public.commitments(series_id, due_date) where series_id is not null;

alter table public.ledger_transactions add column if not exists correction_of uuid
  references public.ledger_transactions(id);

create table if not exists public.debt_payments (
  transaction_id uuid primary key references public.ledger_transactions(id) on delete cascade,
  commitment_id uuid not null references public.commitments(id) on delete cascade,
  principal_pesewas bigint not null check (principal_pesewas > 0),
  interest_pesewas bigint not null check (interest_pesewas >= 0)
);
