-- Owner-scoped categories for cross-device sync (onboarding, bills, add transaction, categories screen).
create table if not exists public.user_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  name text not null,
  archived boolean not null default false,
  is_default boolean not null default false,
  is_subscription boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, kind, name)
);

create index if not exists idx_user_categories_user_kind
  on public.user_categories (user_id, kind, sort_order);
