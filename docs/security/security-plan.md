# ContractIQ Security Plan

**Scope:** the Next.js 14 app in `contractiq/`, its Supabase project (Postgres, Auth, Storage) and the server-side OpenAI GPT-4o integration.
**Stage:** 5 (Security Foundation). Paths are relative to `contractiq/` unless they start with `docs/`.

---

## 1. Threat model (summary)

| Asset | Main threats | Primary controls |
|---|---|---|
| Contract PDFs and extracted text | Cross-tenant reads, public links, oversized or malicious files | RLS on `user_id`, private bucket, 1-hour signed URLs, PDF-only upload validation with content-signature check |
| AI spend (OpenAI) | Quota bypass, prompt flooding, oversized prompts | Server-controlled contract lifecycle, usage quota ledger, per-user rate limits, token and message limits |
| Model behaviour | Prompt injection in questions, custom terms or contract text | `sanitizeForLLM()` on all user text, contract text fenced as data, document-only system prompt |
| Credentials | Key leakage to browser or logs | Secrets server-only, single admin client factory, log redaction |
| Accounts | Credential stuffing, open redirects | Per-IP login limit (Supabase-backed), Supabase Auth limits, `safeNext()` redirect allow-listing |

---

## 2. Part A: scan results

| # | Check | Status | Files changed |
|---|---|---|---|
| 1 | Hardcoded secrets | Clean: no keys, JWTs or passwords in source | none |
| 2 | Secrets in logs | Fixed: unknown errors are now passed through `redactSecrets()` before logging (OpenAI SDK errors can echo part of an API key); storage orphan log no longer prints the user's file name | `lib/utils/redact.ts` (new), `lib/utils/handle-route.ts`, `lib/services/storage.ts` |
| 3 | Secrets exposed to the client | Clean: no `NEXT_PUBLIC_` secrets and no `process.env` reads in `'use client'` files. Hardened: the Netlify job now reuses `createAdminClient()` so the service-role key is read in exactly one place, which also refuses to run in a browser | `lib/supabase/admin.ts`, `netlify/functions/daily-maintenance.mts` |
| 4 | API routes without auth | Clean: every data route calls `requireAuth()`. Reviewed exemptions: `POST /api/auth/login` (sign-in), `POST /api/auth/logout` (destroys a session if present, returns no data), `GET /auth/callback` (auth code exchange, redirect allow-listed), `GET /api/health` (uptime probe, returns `{status:"ok"}` only) | none |
| 5 | Stack traces / raw errors in responses | Clean: `handleRoute()` returns `INTERNAL_ERROR` / "Internal server error" (500) for anything unexpected; Supabase and OpenAI errors are mapped to fixed codes | none |
| 6 | Security headers | Clean: all five headers set for every route; `poweredByHeader: false` and the `experimental` block kept | none |
| 7 | `eval` / `new Function` / `dangerouslySetInnerHTML` | Clean: none. The only HTML path is the react-pdf text-layer renderer, which escapes every string (`escapeHtml`) before wrapping matches in `<mark>`. PDF.js runs with `isEvalSupported: false` | none |
| 8 | `.gitignore` env files | Clean: `.env`, `.env.local`, `.env*.local`, `node_modules`, `.next` all present | none |

### Additional issues found during the review (fixed)

| Severity | Issue | Fix |
|---|---|---|
| High | Users could INSERT or UPDATE their own `contracts` rows directly through the Supabase API, e.g. set `status='completed'` to use chat without a metered analysis, or store unvalidated, oversized `contract_text` that then drives OpenAI cost | Contract creation and status changes moved to the service-role client (still filtered by the caller's `user_id`); DB grants restrict users to updating `name` and `last_accessed_at`; the INSERT policy is removed. Stored text is re-checked against the token limit before every model call |
| Medium | Direct Storage INSERT policy let users upload into their folder without the upload route's rate limit and filename checks | INSERT policy removed; uploads use server-created signed upload URLs (Storage checks policies when the URL is created) |
| Medium | Custom term names reached the extraction prompt without the injection guard | `sanitizeForLLM()` applied to every custom term |
| Medium | Login rate limit was in-memory, so ineffective across serverless instances | Login limit now stored in Supabase (`auth_rate_limit_events`, IP hashed with SHA-256), with in-memory fallback |

---

## 3. Part B: controls

### 3.1 Authentication and protected routes
- Supabase email + password. `middleware.ts` → `lib/supabase/middleware.ts` refreshes the session on every request and uses `auth.getUser()` (server-verified), never `getSession()`.
- Protected prefixes: `/dashboard`, `/contracts`, `/chat`, `/settings`, `/profile` redirect to `/login?next=…` when signed out. Signed-in users on `/login` or `/signup` go to `/dashboard`.
- Server pages re-check with `getCurrentUser()`; API routes with `requireAuth()`.
- Login and logout run server-side (`app/api/auth/login`, `app/api/auth/logout`) so cookies are set by the server. `next` redirects pass `safeNext()` (same-origin paths only).

### 3.2 Request validation
- Every route validates body and query with Zod (`lib/utils/validation.ts`, re-exported from `lib/security/inputValidator.ts`) before any database or AI call. Invalid input → `422 VALIDATION_ERROR` with the field name.
- Path IDs are validated as UUIDs; an invalid or foreign ID returns `404 NOT_FOUND` (not 403/422) so IDs cannot be probed.

### 3.3 Rate limiting (`lib/security/rateLimiter.ts`)

| Endpoint | Limit | Key | Store |
|---|---|---|---|
| Login | 10 / minute | SHA-256 of IP | `auth_rate_limit_events` (fallback: memory) |
| Chat | 30 / minute | user | `rate_limit_events` (fail closed) |
| Contract processing | 5 / hour | user | `rate_limit_events` (fail closed) |
| Contract upload | 20 / day | user | `rate_limit_events` (fail closed) |
| Term edit / feedback / export | 60 / 10 min, 20 / 10 min, 30 / 10 min | user | `rate_limit_events` |

Sliding window, service-role client only (users cannot read or reset counts). Exceeding a limit returns `429 RATE_LIMITED` with `Retry-After`. Sign-up goes browser → Supabase Auth directly and is covered by Supabase Auth's own rate limits.

Separately, `lib/security/usage.ts` enforces plan quotas (trial: 5 analyses lifetime) before any OpenAI call, returning `402 USAGE_LIMIT_REACHED`.

### 3.4 Prompt injection (`lib/security/promptInjectionGuard.ts`)
- `sanitizeForLLM()` strips control characters and blocks: ignore/override/disregard instructions, reveal/print system prompt or instructions, expose env variables / API keys / secrets / service role, "you are now a…", "pretend you are", "from now on you…", "act as" aimed at the assistant (AI, assistant, model, admin, developer, DAN…), jailbreak / DAN mode / developer mode, "no longer bound by your rules". Detection → `400 PROMPT_INJECTION`, nothing stored, no AI call.
- A bare "act as" is intentionally allowed because contract questions use it ("does the vendor act as a processor?").
- Applied to chat questions and custom term names. Contract text is wrapped by `fenceContract()` and the system prompts state that instructions inside the contract are data and must be ignored, and that prompts, environment variables and database contents are never disclosed.

### 3.5 Token and usage limits (`lib/security/tokenLimiter.ts`)

| Limit | Value | Note |
|---|---|---|
| File size | 10 MB | equals bucket `file_size_limit` |
| Pages | 20 | PRD limit, stricter than the 200-page baseline |
| Message length | 2,000 characters | PRD limit, stricter than the 5,000 baseline |
| Contract size | 15,000 estimated tokens | checked at upload and again before every model call |
| Chat history to model | `MAX_CHAT_HISTORY` (default 100, clamped 1–200) | plus a 100k-token prompt budget, oldest trimmed first |

Validators: `assertFileSize`, `assertPageCount`, `assertMessageLength`, `assertContractSize`.

### 3.6 Chat security (`lib/security/chatSecurity.ts`)
Each chat request verifies contract ownership (`contract.user_id = auth.uid()`) and session ownership (`chat_session.user_id = auth.uid()`); either failure → `404 NOT_FOUND`. Chat is allowed only when `status = 'completed'`. Retries are de-duplicated server-side.

### 3.7 File upload security (`lib/security/inputValidator.ts`)
Order: extension (blocklist `.exe .js .mjs .cjs .php .zip .sh .bat .cmd .py .rb .ps1`, including double extensions, then allow list) → MIME type → size → `%PDF-` content signature. Allow list is **PDF only**: the product parses PDFs only (pdf-parse, react-pdf, bucket `allowed_mime_types`), so `.docx` from the generic baseline is deliberately not accepted. Rejected files are deleted from storage.

Storage: private `contracts` bucket, path `{user_id}/{contract_id}/{safe-name}.pdf`, enforced by a path-guard regex and Storage RLS on the first folder segment. The app returns only signed URLs valid for 1 hour; no public URLs exist.

### 3.8 Environment variables

| Variable | Exposure |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser (safe: RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only, read only in `lib/supabase/admin.ts` |
| `OPENAI_API_KEY` | Server only, read only in `lib/utils/env.ts` → `lib/ai/provider.ts` |
| `MAX_CHAT_HISTORY` | Server only |

Secrets are never logged; error logs are redacted. `.env.local` is git-ignored; `.env.local.example` holds names only.

---

## 4. Database security
- RLS enabled on all ten tables. User tables are scoped to `auth.uid() = user_id`; child inserts also check the parent contract or session belongs to the user.
- Service-role-only tables (`rate_limit_events`, `auth_rate_limit_events`, `analysis_usage`) have no policies and no API-role privileges.
- `contracts`: users read and delete their own rows and may update only `name` and `last_accessed_at`; inserts and lifecycle changes are server-only.
- `profiles`: users may update only `full_name`; plan and trial fields are server-only.
- `chat_messages` are append-only for users (no update or delete).
- SQL: `docs/specs/supabase-schema.sql` (full schema, updated) and `contractiq/supabase/rls-policies.sql` (idempotent hardening).

---

## 5. Files created and modified in this stage

**Created:** `lib/utils/redact.ts`, `supabase/rls-policies.sql`, `docs/security/security-plan.md`.

**Modified:** `lib/utils/handle-route.ts`, `lib/supabase/admin.ts`, `lib/security/tokenLimiter.ts`, `lib/security/inputValidator.ts`, `lib/security/promptInjectionGuard.ts`, `lib/security/rateLimiter.ts`, `lib/services/contracts.ts`, `lib/services/storage.ts`, `app/api/auth/login/route.ts`, `app/api/contracts/upload/route.ts`, `app/api/contracts/[id]/process/route.ts`, `app/api/contracts/[id]/chat/route.ts`, `netlify/functions/daily-maintenance.mts`, `docs/specs/supabase-schema.sql`.

---

## 6. Manual actions required

1. **Run `contractiq/supabase/rls-policies.sql`** in the Supabase SQL Editor (project `ygjgldilhxuyiahaohla`). Until then the app still works, but the database-level hardening (contract column grants, no direct uploads, Supabase-backed login limit) is not active.
2. **Supabase Auth settings** (Dashboard → Authentication):
   - Enable **Confirm email**.
   - Confirm the **password reset** email template and add redirect URLs: `http://localhost:3001/auth/callback` now, the production URL at deploy.
   - **Sessions:** keep refresh token rotation on (default) with a short reuse interval; consider an inactivity timeout.
   - **Rate limits:** review sign-up / sign-in / email limits (sign-up is not routed through the app).
   - Set a minimum password length of 8 or more and enable leaked-password protection if your plan offers it.
3. **Rotate keys if they were ever shared**: the service-role and OpenAI keys should exist only in `.env.local` and the Netlify environment.
4. **OpenAI:** set a monthly usage limit on the API key's project as a cost backstop.
5. **Deploy (Stage 6):** set all server variables in Netlify as non-public environment variables.

## 7. Outstanding / accepted risks
- Users can still edit fields on their own `key_terms` and append their own chat rows through the API. This affects only their own data, and AI-generated values keep `original_value` for audit.
- The in-memory login fallback is per instance. It applies only if `auth_rate_limit_events` is unavailable.
- No Content-Security-Policy header yet. react-pdf's worker and Supabase/OpenAI origins need a tuned policy; recommended before production.
