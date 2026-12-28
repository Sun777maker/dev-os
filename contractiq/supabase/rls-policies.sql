-- =====================================================================
-- ContractIQ: security hardening (Stage 5)
-- Paste into the Supabase SQL Editor and run. Idempotent: safe to run
-- more than once, and safe to run after docs/specs/supabase-schema.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Rate limiting tables (service role only)
-- ---------------------------------------------------------------------
create table if not exists public.rate_limit_events (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  action     text        not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_rate_limit_events_lookup
  on public.rate_limit_events (user_id, action, created_at desc);

-- Unauthenticated endpoints (login) are limited per client IP. Only a SHA-256
-- hash of "action:ip" is stored, never the IP itself.
create table if not exists public.auth_rate_limit_events (
  id         uuid        primary key default gen_random_uuid(),
  key_hash   text        not null check (char_length(key_hash) = 64),
  action     text        not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_auth_rate_limit_events_lookup
  on public.auth_rate_limit_events (key_hash, created_at desc);

-- ---------------------------------------------------------------------
-- 2. Row Level Security on every table
-- ---------------------------------------------------------------------
alter table public.profiles               enable row level security;
alter table public.contracts              enable row level security;
alter table public.key_terms              enable row level security;
alter table public.custom_key_terms       enable row level security;
alter table public.chat_sessions          enable row level security;
alter table public.chat_messages          enable row level security;
alter table public.user_feedback          enable row level security;
alter table public.rate_limit_events      enable row level security;
alter table public.auth_rate_limit_events enable row level security;
alter table public.analysis_usage         enable row level security;

-- Service-role-only tables: no policies, and no table privileges for API roles.
revoke all on public.rate_limit_events      from anon, authenticated;
revoke all on public.auth_rate_limit_events from anon, authenticated;
revoke all on public.analysis_usage         from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. contracts: lifecycle columns are server-controlled
--    Contracts are created and moved through uploaded -> processing ->
--    completed/error by the server with the service role (after file,
--    size, page and token validation, quota and rate limits). Users keep
--    SELECT and DELETE on their own rows, and may UPDATE only the display
--    name and last_accessed_at. This stops a user from marking a contract
--    "completed" without a paid analysis, or inserting unvalidated text.
-- ---------------------------------------------------------------------
drop policy if exists contracts_insert_own on public.contracts;
revoke insert on public.contracts from anon, authenticated;
revoke update on public.contracts from anon, authenticated;
grant  update (name, last_accessed_at) on public.contracts to authenticated;

-- ---------------------------------------------------------------------
-- 4. profiles: plan and trial fields stay service-role only
-- ---------------------------------------------------------------------
revoke insert, update on public.profiles from anon, authenticated;
grant  update (full_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 5. Storage: private bucket, no direct client uploads
--    Uploads go through signed upload URLs created by the server after
--    authentication, rate limiting and filename/size checks. Storage
--    checks policies when the URL is created, so users need no INSERT
--    policy; removing it stops uploads that bypass those checks.
-- ---------------------------------------------------------------------
update storage.buckets
   set public = false,
       file_size_limit = 10485760,
       allowed_mime_types = array['application/pdf']
 where id = 'contracts';

drop policy if exists contracts_objects_insert_own on storage.objects;

-- =====================================================================
-- End of security hardening
-- =====================================================================
