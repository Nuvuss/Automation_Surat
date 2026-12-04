-- Supabase schema for Automation Surat anonymous download & Closed Won tracking
-- Run this SQL in Supabase SQL Editor before deploying / using /dashboard

create table if not exists public.download_events (
  id bigint generated always as identity primary key,
  letter_category text not null check (letter_category in ('penawaran', 'loc')),
  letter_type text not null,
  company_name text not null default '-',
  is_closed_won boolean not null default false,
  closed_won_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_download_events_created_at
  on public.download_events (created_at desc);

create index if not exists idx_download_events_cat_type
  on public.download_events (letter_category, letter_type);

create index if not exists idx_download_events_won
  on public.download_events (is_closed_won, created_at desc);

-- Lock down direct browser access; all reads/writes go through Next.js server routes
alter table public.download_events enable row level security;
