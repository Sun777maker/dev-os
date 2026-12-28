-- =====================================================================
-- ContractIQ — Supabase schema (single source of truth)
-- Paste into Supabase Dashboard > SQL Editor > New query > Run.
-- Safe to re-run: uses IF NOT EXISTS, CREATE OR REPLACE and DROP ... IF EXISTS.
-- Every table and column name below is used verbatim by the application.
-- Status/type enums are modelled as text + CHECK constraints (no custom enum types),
-- so values can be extended later without ALTER TYPE.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Extensions
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 2. Shared trigger functions
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Tables (dependency order)
-- ---------------------------------------------------------------------

-- 3.1 profiles: one row per auth user (created by trigger on signup)
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null,
  full_name      text check (full_name is null or char_length(full_name) <= 120),
  plan           text not null default 'trial'
                   check (plan in ('trial', 'starter', 'growth', 'pro')),
  trial_ends_at  timestamptz not null default (now() + interval '14 days'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 3.2 contracts: one uploaded document, its extracted text and processing status
create table if not exists public.contracts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 200),
  original_filename  text not null check (char_length(original_filename) between 1 and 255),
  contract_type      text not null check (contract_type in ('NDA', 'MSA')),
  detected_type      text check (detected_type in ('NDA', 'MSA', 'OTHER')),
  status             text not null default 'uploaded'
                       check (status in ('uploaded', 'processing', 'completed', 'error')),
  contract_text      text not null,
  page_count         integer not null check (page_count between 1 and 20),
  word_count         integer not null check (word_count >= 0),
  token_estimate     integer not null check (token_estimate between 0 and 15000),
  file_path          text,
  file_size_bytes    integer not null check (file_size_bytes between 1 and 10485760),
  error_message      text,
  prompt_tokens      integer check (prompt_tokens is null or prompt_tokens >= 0),
  completion_tokens  integer check (completion_tokens is null or completion_tokens >= 0),
  processing_ms      integer check (processing_ms is null or processing_ms >= 0),
  processed_at       timestamptz,
  last_accessed_at   timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- 3.3 key_terms: extracted (standard or custom) term results per contract
create table if not exists public.key_terms (
  id                uuid primary key default gen_random_uuid(),
  contract_id       uuid not null references public.contracts (id) on delete cascade,
  user_id           uuid not null references auth.users (id) on delete cascade,
  term_name         text not null check (char_length(term_name) between 1 and 60),
  value             text check (value is null or char_length(value) <= 2000),
  original_value    text,
  page_number       integer check (page_number is null or page_number >= 1),
  confidence_score  numeric(4, 3) not null check (confidence_score between 0 and 1),
  source_sentence   text,
  is_custom         boolean not null default false,
  is_edited         boolean not null default false,
  edited_at         timestamptz,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint key_terms_contract_term_key unique (contract_id, term_name)
);

-- 3.4 custom_key_terms: custom terms requested before processing (max 5 per contract)
create table if not exists public.custom_key_terms (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null references public.contracts (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  term_name    text not null check (char_length(term_name) between 2 and 60),
  is_manual    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- 3.5 chat_sessions: one conversation per contract
create table if not exists public.chat_sessions (
  id           uuid primary key default gen_random_uuid(),
  contract_id  uuid not null unique references public.contracts (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 3.6 chat_messages: persistent, immutable chat history
create table if not exists public.chat_messages (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.chat_sessions (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  role               text not null check (role in ('user', 'assistant')),
  content            text not null check (char_length(content) between 1 and 8000),
  cited_pages        integer[] not null default '{}',
  query_type         text check (query_type in ('contract', 'history', 'both')),
  prompt_tokens      integer check (prompt_tokens is null or prompt_tokens >= 0),
  completion_tokens  integer check (completion_tokens is null or completion_tokens >= 0),
  created_at         timestamptz not null default now()
);

-- 3.7 user_feedback: one thumbs rating (+ optional comment) per user per contract
create table if not exists public.user_feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  contract_id  uuid not null references public.contracts (id) on delete cascade,
  rating       text not null check (rating in ('up', 'down')),
  comment      text check (comment is null or char_length(comment) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint user_feedback_user_contract_key unique (user_id, contract_id)
);

-- 3.8 rate_limit_events: sliding-window rate limiting (service role only)
create table if not exists public.rate_limit_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  action      text not null,
  created_at  timestamptz not null default now()
);

-- 3.9 analysis_usage: plan quota ledger (service role only).
-- Survives contract deletion (contract_id set null) so deleting contracts cannot reset a quota.
create table if not exists public.analysis_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  contract_id   uuid references public.contracts (id) on delete set null,
  period_month  date not null default (date_trunc('month', now()))::date,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Indexes
-- ---------------------------------------------------------------------
create index if not exists contracts_user_created_idx      on public.contracts (user_id, created_at desc);
create index if not exists contracts_user_type_idx         on public.contracts (user_id, contract_type);
create index if not exists contracts_retention_idx         on public.contracts (last_accessed_at) where file_path is not null;

create index if not exists key_terms_contract_sort_idx     on public.key_terms (contract_id, sort_order);
create index if not exists key_terms_user_idx              on public.key_terms (user_id);
create index if not exists key_terms_user_edited_idx       on public.key_terms (user_id) where is_edited;

create unique index if not exists custom_key_terms_contract_term_uniq
  on public.custom_key_terms (contract_id, lower(term_name));
create index if not exists custom_key_terms_user_idx       on public.custom_key_terms (user_id);

create index if not exists chat_sessions_user_idx          on public.chat_sessions (user_id);
create index if not exists chat_messages_session_created_idx on public.chat_messages (session_id, created_at);
create index if not exists chat_messages_user_idx          on public.chat_messages (user_id);

create index if not exists user_feedback_contract_idx      on public.user_feedback (contract_id);

create index if not exists idx_rate_limit_events_lookup
  on public.rate_limit_events (user_id, action, created_at desc);

create unique index if not exists analysis_usage_user_contract_month_uniq
  on public.analysis_usage (user_id, contract_id, period_month);
create index if not exists analysis_usage_user_month_idx   on public.analysis_usage (user_id, period_month);

-- ---------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------

-- 5.1 updated_at maintenance (every table that has updated_at)
drop trigger if exists set_updated_at on public.profiles;
create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.contracts;
create trigger set_updated_at before update on public.contracts
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.key_terms;
create trigger set_updated_at before update on public.key_terms
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.chat_sessions;
create trigger set_updated_at before update on public.chat_sessions
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.user_feedback;
create trigger set_updated_at before update on public.user_feedback
  for each row execute function public.set_updated_at();

-- 5.2 Create a profile row when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5.3 At most 5 custom key terms per contract
create or replace function public.enforce_custom_term_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.custom_key_terms where contract_id = new.contract_id) >= 5 then
    raise exception 'A contract can have at most 5 custom key terms'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_custom_term_limit on public.custom_key_terms;
create trigger enforce_custom_term_limit
  before insert on public.custom_key_terms
  for each row execute function public.enforce_custom_term_limit();

-- ---------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.contracts         enable row level security;
alter table public.key_terms         enable row level security;
alter table public.custom_key_terms  enable row level security;
alter table public.chat_sessions     enable row level security;
alter table public.chat_messages     enable row level security;
alter table public.user_feedback     enable row level security;
alter table public.rate_limit_events enable row level security;
alter table public.analysis_usage    enable row level security;

-- 6.1 profiles: read own; update only full_name (plan / trial are service-role only)
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- 6.2 contracts: read, delete and limited update of own rows (inserts and status changes: service role, see 6.9)
drop policy if exists contracts_select_own on public.contracts;
create policy contracts_select_own on public.contracts
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists contracts_update_own on public.contracts;
create policy contracts_update_own on public.contracts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists contracts_delete_own on public.contracts;
create policy contracts_delete_own on public.contracts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 6.3 key_terms: own rows; inserts must target a contract the user owns
drop policy if exists key_terms_select_own on public.key_terms;
create policy key_terms_select_own on public.key_terms
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists key_terms_insert_own on public.key_terms;
create policy key_terms_insert_own on public.key_terms
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.contracts c
                where c.id = contract_id and c.user_id = (select auth.uid()))
  );

drop policy if exists key_terms_update_own on public.key_terms;
create policy key_terms_update_own on public.key_terms
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists key_terms_delete_own on public.key_terms;
create policy key_terms_delete_own on public.key_terms
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 6.4 custom_key_terms
drop policy if exists custom_key_terms_select_own on public.custom_key_terms;
create policy custom_key_terms_select_own on public.custom_key_terms
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists custom_key_terms_insert_own on public.custom_key_terms;
create policy custom_key_terms_insert_own on public.custom_key_terms
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.contracts c
                where c.id = contract_id and c.user_id = (select auth.uid()))
  );

drop policy if exists custom_key_terms_delete_own on public.custom_key_terms;
create policy custom_key_terms_delete_own on public.custom_key_terms
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 6.5 chat_sessions
drop policy if exists chat_sessions_select_own on public.chat_sessions;
create policy chat_sessions_select_own on public.chat_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists chat_sessions_insert_own on public.chat_sessions;
create policy chat_sessions_insert_own on public.chat_sessions
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.contracts c
                where c.id = contract_id and c.user_id = (select auth.uid()))
  );

drop policy if exists chat_sessions_update_own on public.chat_sessions;
create policy chat_sessions_update_own on public.chat_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 6.6 chat_messages: read and append own; no update/delete (immutable, removed by cascade)
drop policy if exists chat_messages_select_own on public.chat_messages;
create policy chat_messages_select_own on public.chat_messages
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists chat_messages_insert_own on public.chat_messages;
create policy chat_messages_insert_own on public.chat_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.chat_sessions s
                where s.id = session_id and s.user_id = (select auth.uid()))
  );

-- 6.7 user_feedback
drop policy if exists user_feedback_select_own on public.user_feedback;
create policy user_feedback_select_own on public.user_feedback
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_feedback_insert_own on public.user_feedback;
create policy user_feedback_insert_own on public.user_feedback
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.contracts c
                where c.id = contract_id and c.user_id = (select auth.uid()))
  );

drop policy if exists user_feedback_update_own on public.user_feedback;
create policy user_feedback_update_own on public.user_feedback
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 6.8 rate_limit_events and analysis_usage: RLS enabled, NO user policies (service role only).

-- 6.9 Security hardening (Stage 5, mirrors contractiq/supabase/rls-policies.sql)
create table if not exists public.auth_rate_limit_events (
  id         uuid        primary key default gen_random_uuid(),
  key_hash   text        not null check (char_length(key_hash) = 64),
  action     text        not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_auth_rate_limit_events_lookup
  on public.auth_rate_limit_events (key_hash, created_at desc);
alter table public.auth_rate_limit_events enable row level security;

revoke all on public.rate_limit_events      from anon, authenticated;
revoke all on public.auth_rate_limit_events from anon, authenticated;
revoke all on public.analysis_usage         from anon, authenticated;

-- contracts lifecycle is server-controlled (service role); users may rename and touch only
drop policy if exists contracts_insert_own on public.contracts;
revoke insert on public.contracts from anon, authenticated;
revoke update on public.contracts from anon, authenticated;
grant  update (name, last_accessed_at) on public.contracts to authenticated;

-- ---------------------------------------------------------------------
-- 7. Storage: private 'contracts' bucket (10 MB, PDF only)
-- Object path: {user_id}/{contract_id}/{safe_filename}.pdf
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contracts', 'contracts', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists contracts_objects_select_own on storage.objects;
create policy contracts_objects_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'contracts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- No INSERT policy: uploads use server-created signed upload URLs (policies are checked at URL creation).
drop policy if exists contracts_objects_insert_own on storage.objects;

drop policy if exists contracts_objects_delete_own on storage.objects;
create policy contracts_objects_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'contracts'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- =====================================================================
-- End of schema
-- =====================================================================
