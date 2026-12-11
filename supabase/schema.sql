create extension if not exists pgcrypto;

create table if not exists public.cash_desks (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null,
  branch_name text not null,
  address text not null,
  zone text not null default 'unknown' check (zone in ('inside_ttk','ttk_to_mkad','outside_mkad','unknown')),
  phone text,
  opening_hours text,
  created_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  cash_desk_id uuid not null references public.cash_desks(id) on delete cascade,
  bank_buys numeric(12,4) not null check (bank_buys > 0),
  bank_sells numeric(12,4) not null check (bank_sells > 0),
  source_name text not null,
  source_url text,
  observed_at timestamptz not null,
  cash_available boolean,
  is_branch_specific boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists quotes_desk_observed_idx on public.quotes(cash_desk_id, observed_at desc);

create table if not exists public.completed_deals (
  id uuid primary key default gen_random_uuid(),
  buy_cash_desk_id uuid references public.cash_desks(id),
  sell_cash_desk_id uuid references public.cash_desks(id),
  usd_amount numeric(14,2) not null,
  buy_rate numeric(12,4) not null,
  sell_rate numeric(12,4) not null,
  net_profit_rub numeric(14,2) not null,
  completed_at timestamptz not null default now(),
  notes text
);

alter table public.cash_desks enable row level security;
alter table public.quotes enable row level security;
alter table public.completed_deals enable row level security;
-- В первой серверной версии доступ выполняется только через service role на backend.
-- Не помещайте service role key в NEXT_PUBLIC_* переменные.
