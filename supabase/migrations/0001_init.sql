-- CEDT intern viewer schema.
-- Run once in Supabase → SQL Editor (or `supabase db push`).
--
-- Writes come only from the local scraper using the service_role key (bypasses RLS).
-- The website reads with the anon key, which RLS limits to SELECT on the public tables.

create table if not exists public.openings (
  opening_id       integer primary key,
  session_id       integer not null,
  company_id       integer,
  company_name_th  text not null default '',
  company_name_en  text not null default '',
  logo_url         text,
  website          text,
  title            text not null,
  salary_amount    numeric,
  salary_type      text,
  salary_text      text not null,
  salary_monthly   integer,
  work_type        text not null,
  office_name      text not null default '',
  address          text not null default '',
  location_note    text not null default '',
  company_map_url  text,
  location_key     text not null,
  tags             text[] not null default '{}',
  quota            integer,
  start_date       timestamptz,
  end_date         timestamptz,
  is_accepting     boolean not null default true,
  coop             boolean not null default false,
  applicants       integer,
  is_active        boolean not null default true,   -- false once it disappears from the site
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists openings_session_active on public.openings (session_id, is_active);

-- Full API payload, kept for future fields. Not readable by the website (contains contact info).
create table if not exists public.openings_raw (
  opening_id  integer primary key references public.openings (opening_id) on delete cascade,
  raw         jsonb not null,
  fetched_at  timestamptz not null default now()
);

create table if not exists public.geocodes (
  location_key text primary key,
  lat          double precision,
  lng          double precision,
  precision    text not null check (precision in ('exact', 'street', 'district', 'none')),
  source       text not null,
  query        text,
  updated_at   timestamptz not null default now()
);

create table if not exists public.scrape_runs (
  id           bigint generated always as identity primary key,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null default 'running'
               check (status in ('running', 'success', 'failed', 'auth_expired')),
  source       text not null default 'api',       -- 'api' or 'json-import'
  session_id   integer,
  total        integer,
  new_count    integer,
  closed_count integer,
  error        text
);
create index if not exists scrape_runs_started on public.scrape_runs (started_at desc);

alter table public.openings     enable row level security;
alter table public.openings_raw enable row level security;
alter table public.geocodes     enable row level security;
alter table public.scrape_runs  enable row level security;

drop policy if exists "public read openings" on public.openings;
create policy "public read openings" on public.openings for select to anon using (true);

drop policy if exists "public read geocodes" on public.geocodes;
create policy "public read geocodes" on public.geocodes for select to anon using (true);

drop policy if exists "public read scrape_runs" on public.scrape_runs;
create policy "public read scrape_runs" on public.scrape_runs for select to anon using (true);

-- openings_raw: no anon policy → only service_role can read it.
