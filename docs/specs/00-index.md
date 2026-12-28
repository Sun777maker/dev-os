# ContractIQ Implementation Specs: Index

**Inputs:** `docs/engineering/hld.md`, `docs/engineering/lld.md`, `CLAUDE.md`, `docs/design.md`, `docs/ContractIQ_PRD.md` v1.0
**Consumers:** Stage 3 (`/frontend-setup`), Stage 4 (feature implementation), Stage 5 (`/security-foundation`), Stage 6 (deploy)

All paths are relative to `contractiq/` unless they start with `docs/` or are `netlify.toml`. There is no `src/` directory, and `@/*` maps to `contractiq/*`.

---

## 1. Spec files, in build order

| # | Spec | Builds | PRD IDs | Depends on |
|---|---|---|---|---|
| 01 | `01-foundations.md` | Dependencies, config, design tokens, shared utils, types, UI primitives, health route | — | — |
| 02 | `02-database-storage.md` | Applying `supabase-schema.sql`, row types, storage conventions | FR-13, FR-14 | 01 |
| 03 | `03-auth.md` | Signup (check-email), login, logout, callback, middleware, `authGuard` | US-001, FR-01 | 01, 02 |
| 04 | `04-security-rate-limiting-usage.md` | `lib/security/*`: rate limiter, quota, token limits, prompt guard, upload validator, ownership helpers | PRD §5, v1.0 | 01–03 |
| 05 | `05-app-shell-dashboard.md` | Authenticated shell, dashboard stats and contract list | US-008, FR-10 | 01–04 |
| 06 | `06-contract-upload-extraction.md` | Direct-to-storage upload, `pdf-parse` extraction, contract creation | US-002, FR-02, FR-03 | 01–05 |
| 07 | `07-term-preview-custom-terms.md` | Term library, preview card, custom terms (≤ 5) | US-005, FR-05 | 06 |
| 08 | `08-ai-extraction-pipeline.md` | Process route, GPT-4o prompts, validation, post-processing, progress UI | US-002–US-004, FR-04, FR-11 | 04, 06, 07 |
| 09 | `09-results-key-terms-panel.md` | Results page, key-terms panel, confidence, "Why?", banners | US-003, US-004, FR-04, FR-07, FR-11 | 08 |
| 10 | `10-document-viewer.md` | PDF viewer (react-pdf), text fallback, click-to-page and highlight | US-006, FR-06, FR-07 | 09 |
| 11 | `11-inline-term-editing.md` | PATCH key term, inline editor, Edited badge | US-009 | 09 |
| 12 | `12-contract-chat.md` | Grounded chat, citations, persistent history | US-007, US-012, FR-08, FR-09 | 04, 08, 10 |
| 13 | `13-contract-deletion-retention.md` | Delete contract, daily maintenance (90-day PDF purge) | PRD §5 retention | 05, 06 |
| 14 | `14-feedback.md` | Thumbs up/down and comment | US-010, FR-12 | 09 |
| 15 | `15-export-csv.md` | Key-terms CSV download | US-011 | 09, 11 |
| 16 | `16-landing-page.md` | Public marketing page | PRD Flow 1 | 01, 03 |
| 17 | `17-deployment-operations.md` | `netlify.toml`, env, Supabase Auth URLs, scheduled function, monitoring | PRD §3, §6 | All |
| 18 | `18-testing-evaluation.md` | Tests and AI eval harness (built only when the user asks for tests) | PRD §10 | All |
| — | `supabase-schema.sql` | Every table, index, trigger, RLS policy and bucket | FR-13, FR-14 | — |
| — | `contractiq/.env.local.example` | Every environment variable | — | — |

## 2. Dependency graph

```mermaid
graph LR
  S01[01 Foundations] --> S02[02 DB] --> S03[03 Auth] --> S04[04 Security]
  S04 --> S05[05 Shell & Dashboard] --> S06[06 Upload]
  S06 --> S07[07 Custom terms] --> S08[08 AI extraction]
  S08 --> S09[09 Results panel] --> S10[10 Viewer]
  S09 --> S11[11 Inline edit] --> S15[15 Export]
  S10 --> S12[12 Chat]
  S08 --> S12
  S09 --> S14[14 Feedback]
  S06 --> S13[13 Delete & retention]
  S03 --> S16[16 Landing]
  S12 --> S17[17 Deploy]
  S17 --> S18[18 Tests]
```

## 3. Refinements to the HLD and LLD

These specs are authoritative wherever they differ from the engineering docs. Each refinement keeps the HLD's intent, aligns with the Stage 3 and Stage 5 skills, or fixes a runtime constraint.

| # | HLD/LLD said | Spec decision | Why |
|---|---|---|---|
| R1 | Tokens `ink`, `canvas`, `surface`, `text-body`, `text-caption`, `rounded-md` | Use the `/frontend-setup` Tailwind names: `content-*`, `surface-*`, `line`, `brand`, `text-body-lg`, `text-body-sm`, `rounded-button`, and so on. Mapping in 01 §4 | Stage 3 writes these exact names |
| R2 | `lib/security/auth-guard.ts`, `rate-limiter.ts`; schemas in `lib/validation/*` | `lib/security/authGuard.ts` (`requireAuth`), `rateLimiter.ts`, `tokenLimiter.ts`, `promptInjectionGuard.ts`, `chatSecurity.ts`, `inputValidator.ts`, `usage.ts`; all Zod schemas in `lib/utils/validation.ts` | Stage 5 patches these files instead of duplicating them |
| R3 | Validation errors → `400 VALIDATION_ERROR` | `422 VALIDATION_ERROR` | Stage 5 contract |
| R4 | Rate limits: upload 10/h, process 10/h, chat 30/10 min, login 10/15 min | Login 10/min (per IP), chat 30/min, process 5/h, upload 20/day, edit 60/10 min, feedback 20/10 min, export 30/10 min | Stage 5 contract |
| R5 | Multipart upload to `/api/contracts/upload`; storage non-blocking | Two steps: the browser uploads directly to Storage with a signed upload URL, then `POST /api/contracts/upload` (JSON) parses the stored file. Storage is required for upload; the text viewer remains the fallback for render failures and purged files | Netlify functions accept request bodies up to 6 MB, which is below the PRD's 10 MB limit |
| R6 | Usage counted from `contracts.processed_at` | New `analysis_usage` ledger table (service role only) | Deleting contracts must not reset a quota |
| R7 | `profiles` update own | Users may update only `full_name` (column grant); `plan` is service-role only | Prevents self-upgrading the plan |
| R8 | `pg_cron` for retention and rate-limit housekeeping | Netlify scheduled function `netlify/functions/daily-maintenance.mts` uses the Storage API | Storage objects must be deleted through the Storage API, not SQL; avoids a `pg_cron` dependency |
| R9 | OpenAI retries implemented by hand | OpenAI SDK `maxRetries: 2` (3 attempts, exponential backoff) plus `timeout: 25_000` | Same behaviour, less code |
| R10 | `react-pdf` worker at `public/pdf.worker.min.mjs` | `react-pdf@7.7.3` (pdfjs-dist 3.11.174); worker resolved through `new URL('pdfjs-dist/build/pdf.worker.min.js', import.meta.url)`; webpack alias `canvas: false` | Works with Next 14 webpack without copying files |
| R11 | Trial expiry returns `403 TRIAL_EXPIRED` | Trial quota (5 analyses) enforced; expiry stored but not enforced until billing exists | No upgrade path exists in MVP |
| R12 | Chat sends the contract except for "history" questions | The contract text is always sent; the query type only adjusts instructions | Simpler and always grounded |
| R13 | Prompt-injection guard added in Stage 5 | Built in Stage 4: chat messages pass `sanitizeForLLM()` (`400 PROMPT_INJECTION`) | Ships secure from the first build |

## 4. Global rules every spec inherits

- **Stack:** Next.js 14.2.15 App Router, TypeScript strict, Tailwind 3.4, `@supabase/ssr`, OpenAI `gpt-4o` server-side only, Zod, `pdf-parse` (imported as `pdf-parse/lib/pdf-parse.js`).
- **API routes:** wrapped in `handleRoute()`; auth check first (`requireAuth()`), then rate limit, then Zod validation; errors are `{ error: { code, message } }`; no stack traces.
- **IDs:** route ids are validated as UUIDs. Another user's id returns `404 NOT_FOUND`, never 403.
- **UI:** semantic Tailwind tokens only, no hex values in components. Every screen implements loading, empty and error states. `'use client'` only where state or events are needed.
- **Secrets:** `OPENAI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read only in server modules that `import 'server-only'`.
- **Definition of Done** (each build stage): from `contractiq/`, `npm install`, `npx tsc --noEmit`, `npm run lint` and `npm run build` all succeed. No `TODO`s or placeholders.
