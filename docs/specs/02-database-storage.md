# 02: Database & Storage

**Purpose:** Create the database, RLS and storage in Supabase, and define the TypeScript row types and data-access conventions every feature uses.
**Depends on:** 01
**PRD refs:** FR-13 (single SQL file), FR-14 (storage bucket and policies), §5 Security & Privacy

---

## 1. Apply the schema (one-time, done by the user)

1. Supabase Dashboard → **SQL Editor** → New query → paste all of `docs/specs/supabase-schema.sql` → **Run**. The script is idempotent and can be re-run safely.
2. Authentication → Providers → **Email** enabled; "Confirm email" **on**. The app supports both on and off.
3. Authentication → URL Configuration: set **Site URL** to `http://localhost:3000` and add `http://localhost:3000/auth/callback` under **Redirect URLs**. Production URLs are added in spec 17.

## 2. Tables (summary; the SQL file is authoritative)

| Table | Owner column | Purpose | User RLS |
|---|---|---|---|
| `profiles` | `id` | Plan (`trial`\|`starter`\|`growth`\|`pro`), `trial_ends_at` | select own; update `full_name` only |
| `contracts` | `user_id` | Document, `contract_text` with `[PAGE N]` markers, `status`, `file_path` | full CRUD own |
| `key_terms` | `user_id` | Extracted values, `confidence_score numeric(4,3)` 0–1, `source_sentence`, edit tracking | select, insert (owned contract), update, delete own |
| `custom_key_terms` | `user_id` | ≤ 5 requested custom terms (trigger enforced) | select, insert (owned contract), delete own |
| `chat_sessions` | `user_id` | One per contract (`contract_id` unique) | select, insert (owned contract), update own |
| `chat_messages` | `user_id` | Immutable messages with `cited_pages int[]`, `query_type` | select, insert (owned session) |
| `user_feedback` | `user_id` | Unique per (`user_id`, `contract_id`) | select, insert (owned contract), update own |
| `rate_limit_events` | `user_id` | Sliding-window events | **none** (service role) |
| `analysis_usage` | `user_id` | Quota ledger, unique per (`user_id`, `contract_id`, `period_month`) | **none** (service role) |

Status machine for `contracts.status`:

```mermaid
stateDiagram-v2
  [*] --> uploaded: POST /api/contracts/upload
  uploaded --> processing: POST /process
  error --> processing: Try again
  completed --> processing: Re-run analysis
  processing --> completed: AI success
  processing --> error: AI failure
  processing --> processing: stale > 5 min, retry allowed
```

Cascade rules: deleting a `contracts` row deletes its `key_terms`, `custom_key_terms`, `chat_sessions` (and through them `chat_messages`) and `user_feedback`; `analysis_usage.contract_id` is set to null. Deleting an auth user cascades everything.

## 3. Row types (`types/database.ts`)

Plain interfaces matching the SQL exactly. The Supabase clients stay untyped, as scaffolded. Services cast query results to these types and map them to domain types (01 §8).

```ts
export interface ProfileRow { id: string; email: string; full_name: string | null; plan: 'trial' | 'starter' | 'growth' | 'pro'; trial_ends_at: string; created_at: string; updated_at: string; }
export interface ContractRow { id: string; user_id: string; name: string; original_filename: string; contract_type: 'NDA' | 'MSA'; detected_type: 'NDA' | 'MSA' | 'OTHER' | null; status: 'uploaded' | 'processing' | 'completed' | 'error'; contract_text: string; page_count: number; word_count: number; token_estimate: number; file_path: string | null; file_size_bytes: number; error_message: string | null; prompt_tokens: number | null; completion_tokens: number | null; processing_ms: number | null; processed_at: string | null; last_accessed_at: string; created_at: string; updated_at: string; }
export interface KeyTermRow { id: string; contract_id: string; user_id: string; term_name: string; value: string | null; original_value: string | null; page_number: number | null; confidence_score: string | number; source_sentence: string | null; is_custom: boolean; is_edited: boolean; edited_at: string | null; sort_order: number; created_at: string; updated_at: string; }
export interface CustomKeyTermRow { id: string; contract_id: string; user_id: string; term_name: string; is_manual: boolean; created_at: string; }
export interface ChatSessionRow { id: string; contract_id: string; user_id: string; created_at: string; updated_at: string; }
export interface ChatMessageRow { id: string; session_id: string; user_id: string; role: 'user' | 'assistant'; content: string; cited_pages: number[]; query_type: 'contract' | 'history' | 'both' | null; prompt_tokens: number | null; completion_tokens: number | null; created_at: string; }
export interface UserFeedbackRow { id: string; user_id: string; contract_id: string; rating: 'up' | 'down'; comment: string | null; created_at: string; updated_at: string; }
export interface RateLimitEventRow { id: string; user_id: string; action: string; created_at: string; }
export interface AnalysisUsageRow { id: string; user_id: string; contract_id: string | null; period_month: string; created_at: string; }
```

## 4. Data-access conventions

| Rule | Detail |
|---|---|
| Which client | User-scoped reads and writes use `createClient()` from `lib/supabase/server.ts`, so RLS applies. Use `createAdminClient()` **only** for: storage signed upload URLs, storage download and remove, `rate_limit_events`, `analysis_usage`, `profiles.plan` reads, and the scheduled maintenance function |
| Ownership | Every query on a user table also adds `.eq('user_id', user.id)` (defence in depth on top of RLS). Zero rows returns `404 NOT_FOUND` |
| Column lists | Never `select('*')` on `contracts` in list views; `contract_text` is large. Use `CONTRACT_LIST_COLUMNS = 'id,name,contract_type,status,page_count,created_at,updated_at,processed_at'` |
| Services | DB orchestration lives in `lib/services/*.ts` (`import 'server-only'`). Routes and server components call services, never ad-hoc queries |
| Errors | A Supabase `error` on any query results in `throw new ApiError('INTERNAL_ERROR','Internal server error',500)` after `console.error('[db] <service.fn>:', error.code)` |
| Numeric | `Number(row.confidence_score)` in every mapper |

## 5. Storage conventions

| Item | Value |
|---|---|
| Bucket | `contracts` (private, 10,485,760 bytes, `application/pdf` only) |
| Object path | `{user_id}/{contract_id}/{safe_filename}` where `safe_filename = toSafeFilename(original)` |
| `toSafeFilename` (`lib/utils/format.ts`) | Lower-cases; strips a trailing `.pdf`; replaces every char not in `[a-z0-9.-]` with `-`; collapses repeats; trims `-`; truncates to 96 chars; returns `'contract'` if empty; appends `.pdf` |
| Upload | Browser `uploadToSignedUrl` with a token from `createSignedUploadUrl` (spec 06) |
| Read | `createSignedUrl(file_path, 3600)` with the **user's** server client (storage select policy) |
| Delete | `createAdminClient().storage.from('contracts').remove([path])`, only after asserting `path.startsWith(`${user.id}/`)` |
| Public URLs | Never generated |

## 6. Edge cases

- **Re-running the SQL** leaves data intact. Policies and triggers are dropped and recreated; the bucket settings are re-asserted.
- **A user created before the trigger existed** has no `profiles` row. The usage service (04) treats a missing profile as `plan = 'trial'` and inserts the row through the admin client.
- **A custom term limit breach at DB level** (sixth row) raises `check_violation`; the API validates first, so users never see it.

## 7. Acceptance criteria

- [ ] The SQL runs without errors on a fresh project and again on the same project.
- [ ] Signing up creates exactly one `profiles` row with `plan = 'trial'`.
- [ ] With user A's session, selecting user B's `contracts` returns 0 rows, and inserting a `key_terms` row for B's contract is rejected.
- [ ] An authenticated user cannot `update profiles set plan = 'pro'` (permission denied).
- [ ] An `anon` or `authenticated` select on `rate_limit_events` and `analysis_usage` returns 0 rows.
- [ ] The storage object `B/…/x.pdf` cannot be read with a signed URL created by user A.
