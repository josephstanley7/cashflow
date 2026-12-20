create table if not exists public.account_deletion_feedback (
  id uuid primary key default gen_random_uuid(),
  reason text not null check (char_length(reason) between 1 and 120),
  details text check (details is null or char_length(details) <= 500),
  created_at timestamptz not null default now()
);
