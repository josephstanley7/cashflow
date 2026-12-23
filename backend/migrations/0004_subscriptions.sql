-- Add subscription commitment kind and snooze support.
alter table public.commitments
  drop constraint if exists commitments_kind_check;

alter table public.commitments
  add constraint commitments_kind_check
  check (kind in ('bill', 'debt', 'expected_income', 'subscription'));

alter table public.commitments
  add column if not exists snoozed_until date;
