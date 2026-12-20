alter table public.app_users alter column password_hash drop not null;
alter table public.app_users add column if not exists session_version integer not null default 0;

create table if not exists public.auth_identities (
  provider text not null check (provider in ('google')),
  provider_subject text not null,
  user_id uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (provider, provider_subject),
  unique (provider, user_id)
);

create table if not exists public.password_recovery_tokens (
  token_hash bytea primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_recovery_tokens_user_idx
  on public.password_recovery_tokens(user_id, expires_at);

create table if not exists public.password_recovery_limits (
  address_hash bytea primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count between 1 and 3),
  last_requested_at timestamptz not null default now()
);
