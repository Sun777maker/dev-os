# ContractIQ — Low-Level Design (LLD)

**Companion to:** `docs/engineering/hld.md` (table, column, route and token names here match the HLD exactly)
**Source PRD:** `docs/ContractIQ_PRD.md` v1.0
**Stack:** per `CLAUDE.md` — Next.js 14.2 App Router (no `src/`), Supabase, OpenAI GPT-4o server-side, Zod, Tailwind tokens from `docs/design.md`

Each feature block contains: **User flow · DB schema · DB tasks · API routes · State management · Component spec · Design · Edge cases**.
Design tokens referenced (defined in HLD §6.2): `brand`, `brand-hover`, `brand-subtle`, `ink`, `ink-muted`, `ink-subtle`, `surface`, `canvas`, `line`, `line-strong`, `success(-subtle)`, `warning(-subtle)`, `danger(-subtle)`, `accent`; radii `sm` 4 / `md` 6 / `lg` 8 / `xl` 12; type `text-h5`, `text-body`, `text-caption`.

Shared building blocks used by every feature:
- `lib/utils/handle-route.ts` — `handleRoute(async (req, ctx) => …)` wraps every route: catches `ApiError`/`ZodError`, returns `{ error: { code, message } }` with status, never a stack trace.
- `lib/security/auth-guard.ts` — `requireUser()` → `{ supabase, user }` or `ApiError('UNAUTHORIZED', 'Please sign in.', 401)`.
- `lib/security/rate-limiter.ts` — `rateLimit(userId, action)` → throws `ApiError('RATE_LIMITED', …, 429)` with `retryAfter`.
- `lib/validation/*` — Zod schemas imported by both route and client form.

---

## F1 — Authentication & Session (US-001, FR-01)

**User flow**
1. `/signup`: email, password (8–72), confirm password → client validates with `signupSchema` → `createClient()` (browser) `auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } })`.
2. If `data.session` → `router.replace('/dashboard')`; else render `CheckEmailState` ("We sent a confirmation link to {email}"), with "Resend email" (`auth.resend({ type: 'signup', email })`, 60 s cooldown).
3. Confirmation link → `/auth/callback?code=…` → session → `/dashboard`.
4. `/login`: email + password → `POST /api/auth/login` → `router.replace(next ?? '/dashboard')`.
5. User menu "Sign out" → `POST /api/auth/logout` → `router.replace('/login')`.
6. Any request to `/dashboard` or `/contracts/*` without a session → middleware 307 → `/login?next=<path>`; signed-in user on `/login`/`/signup` → `/dashboard`.

**DB schema** — `profiles` (id, email, full_name, plan, trial_ends_at, created_at, updated_at) per HLD §8.1.

**DB tasks**
- Trigger `on_auth_user_created AFTER INSERT ON auth.users` → `public.handle_new_user()` (`security definer`, `set search_path = public`): `insert into profiles(id, email) values (new.id, new.email)`.
- Trigger `set_updated_at` on `profiles`.
- RLS: `profiles_select_own` (`using auth.uid() = id`), `profiles_update_own` (`using/with check auth.uid() = id`).

**API routes**
- `POST /api/auth/login` — `loginSchema = { email, password }`; rate limit `login` by IP (in-memory map, 10 / 15 min); `supabase.auth.signInWithPassword`; map Supabase errors: "Invalid login credentials" → `401 INVALID_CREDENTIALS` "Email or password is incorrect."; "Email not confirmed" → `403 EMAIL_NOT_CONFIRMED` "Please confirm your email first."; 200 `{ user: { id, email } }`.
- `POST /api/auth/logout` — `supabase.auth.signOut()`; 200 `{ success: true }`.
- `GET /auth/callback` — `code` required; `exchangeCodeForSession(code)`; `next` sanitised (`startsWith('/') && !startsWith('//')`, default `/dashboard`); failure → `/login?error=auth_callback`.
- `middleware.ts` — `updateSession(request)` from `lib/supabase/middleware.ts` returns `{ response, user }`; protected prefixes `['/dashboard', '/contracts']`; matcher `/((?!_next/static|_next/image|favicon.ico|api/health|.*\\.(?:svg|png|jpg|ico|mjs)$).*)`.

**State management** — Form state local (`useState` for fields, `status: 'idle'|'submitting'|'check-email'|'error'`, `error?: string`). Session lives in HTTP-only cookies; server components read `supabase.auth.getUser()`.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `LoginForm` | `next?: string` | Fields + submit; disabled while submitting; inline field errors; banner for API error; link to `/signup` |
| `SignupForm` | — | Password strength hint; confirm mismatch error; switches to `CheckEmailState` |
| `CheckEmailState` | `email: string` | Mail icon, message, Resend button with cooldown countdown, link to `/login` |
| `UserMenu` | `email: string` | Dropdown with email (caption) and "Sign out" |

**Design** — `(auth)/layout.tsx`: `bg-canvas min-h-dvh grid place-items-center`; card `bg-surface rounded-lg border border-line p-8 w-full max-w-sm`; heading `text-h5 text-ink`; labels `text-caption text-ink-muted`; inputs `rounded-md border-line-strong focus:ring-2 focus:ring-brand`; primary button `bg-brand hover:bg-brand-hover text-surface rounded-md h-10`; error banner `bg-danger-subtle text-danger rounded-md`.

**Edge cases** — Existing email on signup (Supabase returns a user with empty identities) → show "If this email is new, check your inbox; otherwise sign in." (no account enumeration). Expired/used confirmation link → `/login?error=auth_callback` banner "That link has expired. Sign in or request a new one." Double submit → disabled button. Session expiry mid-use → API returns 401 → client redirects to `/login?next=…`. Open-redirect via `next` blocked.

---

## F2 — Landing Page (PRD Flow 1)

**User flow** — Anonymous visitor on `/` sees value prop, demo image, how-it-works (Upload → Extract → Chat), CTAs "Sign In" (`/login`) and "Get Started Free" (`/signup`). Signed-in visitor sees "Go to dashboard" instead.

**DB schema / tasks** — None.

**API routes** — None (server component reads `getUser()` only to swap the CTA).

**State management** — None (static server component).

**Component spec**
| Component | Content |
|---|---|
| `Hero` | Headline "Understand any NDA or MSA in minutes", subcopy, two CTAs, product screenshot (`public/og-image.png`, `next/image`) |
| `ValueProps` | 4 items: page-level references, confidence scores, custom terms, grounded chat (lucide icons) |
| `HowItWorks` | 3 numbered steps |
| `Footer` | Disclaimer "ContractIQ is an AI-assisted review tool, not legal advice.", "Powered by OpenAI GPT-4o", © year |

**Design** — Page padding `px-6 md:px-28 py-24` (112/96 per design.md on desktop); sections separated by `gap-10` (40px); headline `text-h1 text-ink`; body `text-body text-ink-muted`; CTA primary `bg-brand`, secondary `border border-line-strong text-ink`.

**Edge cases** — No dynamic data, so no error state; images have `alt`; renders at 320 px without horizontal scroll.

---

## F3 — Dashboard & Contract History (US-008, FR-10)

**User flow**
1. `/dashboard` server component: `requireUser` (redirect if none) → `getDashboardStats(supabase)` + `listContracts(supabase, { sort: 'created_at', order: 'desc' })`.
2. Renders `StatsCards` (Total, NDA, MSA) and `ContractsTable` (Name, Type, Uploaded, Status, actions).
3. User sorts by column header (client-side on the loaded list; server `GET /api/contracts?sort=&order=` used on refresh), filters by name (search input), clicks row → `/contracts/[id]` (status `uploaded` → `/contracts/new?resume=[id]` to continue to processing).
4. Row menu → Delete (F13).

**DB schema** — `contracts` (read only here).

**DB tasks**
- Stats: `select contract_type, status, count(*) from contracts group by contract_type, status` (RLS scoped) → aggregate in `lib/services/contracts.ts#getDashboardStats`.
- List: `select id, name, contract_type, status, page_count, created_at, processed_at from contracts order by {sort} {order}` — sort whitelist `created_at|name|contract_type`.
- Index used: `contracts (user_id, created_at desc)`.

**API routes**
- `GET /api/contracts` — query `listContractsQuerySchema = { sort: enum default 'created_at', order: enum default 'desc' }` → 200 `{ contracts }`.
- `GET /api/dashboard/stats` — 200 `{ total, by_type: { NDA, MSA }, by_status: { uploaded, processing, completed, error } }`.

**State management** — Initial data from server props; `ContractsTable` local state `{ sortKey, sortDir, query }`; `useMemo` for derived rows; after delete `router.refresh()`.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `StatsCards` | `stats: DashboardStats` | 3 cards; numbers `tabular-nums` |
| `ContractsTable` | `contracts: ContractListItem[]` | Sortable headers (`aria-sort`), search box, status badge, relative date with full date tooltip, row click / Enter opens |
| `StatusBadge` | `status: ContractStatus` | uploaded=`ink-muted` on `canvas`, processing=`brand` on `brand-subtle` with spinner, completed=`success` on `success-subtle`, error=`danger` on `danger-subtle` |
| `EmptyState` | `title, description, action` | "No contracts reviewed yet — upload your first contract to begin" + "Review a Contract" |

**Design** — Content max width `max-w-6xl`, `gap-10` between stats and table; cards `bg-surface border border-line rounded-lg p-6`; card label `text-caption text-ink-muted`, value `text-h4 text-ink`; table header `text-caption text-ink-muted bg-canvas`, rows `border-b border-line hover:bg-canvas`; primary CTA top-right `bg-brand`.

**Edge cases** — Zero contracts → empty state (no table). Long names → `truncate` with `title`. Contract stuck in `processing` > 5 min → badge shows "Error — retry" (treated as `error` in UI; process route allows retry when `updated_at` older than 5 min). Load failure → `error.tsx` with Retry (`reset()`). Mobile → table becomes stacked cards.

---

## F4 — Contract Upload & Text Extraction (US-002, FR-02, FR-03)

**User flow**
1. `/contracts/new` step **Upload**: `ContractTypeSelect` (NDA/MSA, required, default none) + `UploadDropzone` (disabled until type chosen).
2. User drops/selects one PDF → client checks: single file, `.pdf`/`application/pdf`, ≤ 10 MB → else inline error.
3. `POST /api/contracts/upload` (multipart) with `XMLHttpRequest` for real upload progress → server extraction → `201 { contract }`.
4. Wizard moves to step **Preview** (F5) holding `contractId`.

**DB schema** — `contracts` (insert), Storage bucket `contracts`.

**DB tasks**
- `insert into contracts (user_id, name, original_filename, contract_type, status, contract_text, page_count, word_count, token_estimate, file_size_bytes) values (…) returning *` via server client (RLS `with check auth.uid() = user_id`).
- Storage (service role via `createAdminClient()`): `upload(`${user.id}/${contract.id}/${safeFilename}`, buffer, { contentType: 'application/pdf', upsert: false })`; on success `update contracts set file_path = … where id = …`; on failure log and keep `file_path = null` (non-blocking, AD-7).
- `safeFilename` = filename lower-cased, non `[a-z0-9.-]` → `-`, max 100 chars, ends `.pdf`.

**API routes** — `POST /api/contracts/upload`
1. `requireUser()`; `rateLimit(user.id, 'upload')` (10/hour).
2. `formData()`; `uploadFieldsSchema = { contract_type: z.enum(['NDA','MSA']) }`; `file instanceof File`.
3. `validateUpload(file)` (`lib/security/upload-validator.ts`): size ≤ 10,485,760 → else `413 FILE_TOO_LARGE`; type `application/pdf`; first 5 bytes `%PDF-` → else `400 INVALID_FILE`.
4. `extractText(buffer)` (`lib/pdf/extract-text.ts`): `pdf(buffer, { pagerender })` where `pagerender` collects each page's text; output `pages.map((t,i) => `[PAGE ${i+1}]\n${normalise(t)}`).join('\n\n')`; returns `{ text, pageCount, wordCount, tokenEstimate: Math.ceil(text.length/4) }`; parse exception → `422 PDF_PARSE_FAILED`.
5. Checks: `pageCount > 20` → `422 TOO_MANY_PAGES` "Contracts are limited to 20 pages."; `wordCount < 100` → `422 SCANNED_PDF` "Scanned PDFs are not supported yet."; `tokenEstimate > 15000` → `422 CONTRACT_TOO_LONG` "This contract is too long for now — longer contract support is coming."
6. Insert + storage; respond `201 { contract: { id, name, contract_type, status, page_count, word_count, token_estimate, has_file } }`.
- `export const runtime = 'nodejs'`; `export const maxDuration = 60`.

**State management** — `useUpload()` hook: `{ state: 'idle'|'uploading'|'extracting'|'done'|'error', progress: number, error?: {code,message}, contract?: ContractSummary, upload(file, type) }`. Progress from `xhr.upload.onprogress`; switches to `extracting` (indeterminate) when bytes are sent.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `ContractTypeSelect` | `value, onChange` | Two radio cards NDA / MSA with one-line descriptions; keyboard arrows |
| `UploadDropzone` | `disabled, onFile, error` | `<label>` wrapping hidden `<input type=file accept="application/pdf">`; drag-over state; shows limits "PDF · max 10 MB · max 20 pages" |
| `UploadProgress` | `state, progress, fileName` | Determinate bar while uploading (real bytes), indeterminate "Extracting text…" after |

**Design** — Wizard container `max-w-3xl mx-auto bg-surface border border-line rounded-lg p-8`; stepper `text-caption`; dropzone `border-2 border-dashed border-line-strong rounded-lg bg-canvas p-12`, drag-over `border-brand bg-brand-subtle`; error text `text-caption text-danger`.

**Edge cases** — Multiple files dropped → "Upload one PDF at a time." Password-protected PDF → `PDF_PARSE_FAILED` "This PDF is password-protected." Renamed non-PDF → magic-byte check fails. Storage outage → contract still created, viewer uses text fallback. Network drop mid-upload → error state, file kept in memory for "Try again". Duplicate file name → allowed (unique by id). User leaves page after upload → contract is `uploaded`; dashboard row resumes to processing.

---

## F5 — Key-Term Preview & Custom Terms (US-005, FR-05)

**User flow**
1. Immediately on type selection (before/while uploading), `TermPreviewCard` lists the standard terms for the type from `lib/ai/prompts/term-library.ts`.
2. User clicks "+ Add Key Term" → input (2–60 chars) → Enter adds chip with "Custom" badge; × removes; max 5 (button disabled with hint "Up to 5 custom terms").
3. Duplicates (case-insensitive, incl. standard term names) rejected with inline message.
4. Custom terms are sent with "Process Contract" (F6).

**DB schema** — `custom_key_terms` (contract_id, user_id, term_name, is_manual, created_at).

**DB tasks** (executed inside the process route, F6)
- `delete from custom_key_terms where contract_id = $1` then bulk `insert` the submitted list (idempotent re-process).
- Trigger `enforce_custom_term_limit BEFORE INSERT` raises if count ≥ 5 for the contract.
- Unique index `(contract_id, lower(term_name))`.

**API routes** — None of its own; payload part of `POST /api/contracts/[id]/process`.

**State management** — `NewContractWizard` holds `customTerms: string[]`; validation via `customTermSchema = z.string().trim().min(2).max(60)` and list `.max(5)`.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `TermPreviewCard` | `contractType, customTerms, onAdd, onRemove` | Standard terms as neutral chips; custom chips with `accent` badge; count "10 standard + 2 custom" |
| `CustomTermInput` | `onAdd, disabled, existing` | Input + Add button; Enter submits; error message below |

**Design** — Card `bg-surface border border-line rounded-lg p-6`; standard chip `bg-canvas text-ink rounded-sm px-2 py-1 text-caption`; custom badge `text-accent` with `bg-canvas border border-line`; spacing `gap-2`.

**Edge cases** — Re-entering the same custom term with different casing → rejected. Custom term identical to a standard term → rejected "Already included." Whitespace-only → rejected. Very long term → capped at 60 chars. Changing contract type after adding custom terms keeps custom terms, swaps the standard list.

---

## F6 — AI Extraction Pipeline (US-002, US-003, US-004, FR-04, FR-11)

**User flow**
1. User clicks "Process Contract" → `ProcessingProgress` shows 3 steps: ① Extracting text (✓, already done at upload) ② Analysing with AI (active) ③ Compiling results.
2. `POST /api/contracts/[id]/process { custom_terms }`.
3. Success → step ③ ✓ → `router.push('/contracts/[id]')`.
4. Failure → `ProcessError` with message + "Try again" (same request) + "Back to dashboard".

**DB schema** — `contracts` (status, detected_type, error_message, prompt_tokens, completion_tokens, processing_ms, processed_at), `key_terms`, `custom_key_terms`.

**DB tasks**
1. `select id, status, contract_type, contract_text, page_count, updated_at from contracts where id = $1` (RLS) → 404 if none.
2. If `status = 'processing'` and `updated_at > now() - interval '5 minutes'` → `409 ALREADY_PROCESSING`.
3. Usage check (`lib/security/usage.ts`): count `contracts` with `processed_at` in current calendar month (trial: total count) vs plan quota from `profiles.plan` → `402 USAGE_LIMIT_REACHED`.
4. Replace `custom_key_terms` (F5); `update contracts set status='processing', error_message=null`.
5. Call AI (below). On success, in sequence: `delete from key_terms where contract_id=$1`; bulk insert terms with `sort_order` (standard library order, then custom in input order); `update contracts set status='completed', detected_type, prompt_tokens, completion_tokens, processing_ms, processed_at=now()`.
6. On failure: `update contracts set status='error', error_message=<code>`.

**API routes** — `POST /api/contracts/[id]/process` (`runtime='nodejs'`, `maxDuration=60`)
- `processContractSchema = { custom_terms: z.array(customTermSchema).max(5).default([]) }` + case-insensitive uniqueness refine.
- `requireUser`, `rateLimit('process')` (10/hour).
- `extractKeyTerms({ text, contractType, customTerms, pageCount, userId })` in `lib/ai/extract.ts`:
  - Builds messages from `lib/ai/prompts/extraction.ts` (`PROMPT_VERSION='extract-v1.0'`): system (rules + schema + 3 NDA + 3 MSA few-shot from `few-shot.ts`), user (`Contract type: NDA`, requested term list, `<contract>…</contract>`).
  - `provider.complete({ model: 'gpt-4o', temperature: 0.1, max_tokens: 2000, response_format: { type: 'json_object' }, user: sha256(userId) })` with retry 3× (1/2/4 s) on 429/5xx/timeout (25 s) → else `ApiError('AI_UNAVAILABLE', "We couldn't analyse this contract. Try again in a few minutes.", 502)`.
  - Parse JSON + `extractionOutputSchema`; on failure one repair call; still invalid → `ApiError('AI_INVALID_OUTPUT', …, 422)`.
  - Post-process: ensure each requested term exactly once; clamp page; verify `source_sentence` substring (whitespace-normalised, case-insensitive) else cap confidence 0.49; round confidence to 3 dp.
  - Returns `{ detectedType, terms, usage: { prompt_tokens, completion_tokens }, ms }`.
- 200 `{ contract: { id, status, detected_type, processed_at }, key_terms }`.

**State management** — `useProcessContract(contractId)` → `{ state: 'idle'|'processing'|'done'|'error', step: 1|2|3, error?, run(customTerms) }`; step 2 active while awaiting; `aria-live="polite"` announcements.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `ProcessingProgress` | `step, state` | Vertical stepper; active step spinner; completed check; never shows fake percentages |
| `ProcessError` | `error, onRetry` | Danger banner with message per code; Retry button; USAGE_LIMIT_REACHED shows plan message instead of Retry |

**Design** — Stepper icons `text-brand` (active), `text-success` (done), `text-ink-subtle` (pending); labels `text-body`; error banner `bg-danger-subtle border border-danger rounded-md p-4 text-danger`.

**Edge cases** — Browser closed mid-processing → server completes; dashboard shows final status. Re-process a completed contract (from "Re-run analysis" on results header) → replaces key_terms, discards edits after a confirm dialog warning. Model returns extra unrequested terms → dropped. Model returns page 0 / > page_count → null page. Netlify timeout (60 s) → client sees network error; status remains `processing` until the 5-minute stale window, after which retry is allowed. Prompt injection inside contract text ("ignore previous instructions") → fenced as data; output still schema-validated.

---

## F7 — Results: Key Terms Panel (US-003, US-004, FR-04, FR-11)

**User flow**
1. `/contracts/[id]` loads contract + key terms (server). Right panel tab **Key Terms** active by default.
2. Each row: Term name · Value (or "Not found in document") · Page chip · Confidence badge (%).
3. Confidence < 50% → ⚠️ icon + non-dismissible tooltip "Low confidence — we recommend verifying this in the document directly." and viewer auto-highlights the nearest page span when the row is focused/opened.
4. "Why?" expands the verbatim `source_sentence` in a quote block.
5. Page chip click → sets `targetPage` + `highlightText = source_sentence` (F8).
6. Header shows type badge, `TypeMismatchBanner` if `detected_type` ≠ `contract_type`, `DisclaimerBanner` always.

**DB schema** — `key_terms`, `contracts`.

**DB tasks** — `select * from key_terms where contract_id=$1 order by sort_order` (RLS); `update contracts set last_accessed_at=now()` on page load.

**API routes** — `GET /api/contracts/[id]` (used for client refresh) → `{ contract, key_terms, signed_url }`.

**State management** — `ResultsView` client component owns `{ activeTab: 'terms'|'chat', targetPage: number|null, highlightText: string|null, keyTerms: KeyTerm[] }`; `useKeyTerms(initial)` provides optimistic updates for F9.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `KeyTermsPanel` | `terms, onNavigate(page, text), onUpdate(term)` | Grouped: standard then "Custom terms" heading; summary line "12 terms · 2 need review" |
| `KeyTermRow` | `term, onNavigate, onUpdate` | Value click → `InlineEditor` (F9); keyboard accessible |
| `ConfidenceBadge` | `score: number` | `≥0.8` `bg-success-subtle text-success`; `0.5–0.79` `bg-warning-subtle text-warning`; `<0.5` `bg-danger-subtle text-danger` + ⚠️; text `${round(score*100)}%` + `aria-label="Confidence 42 percent, low"` |
| `PageChip` | `page: number|null, onClick` | `p. 4` button; null → "—" non-interactive |
| `WhyDisclosure` | `sentence: string|null` | `<details>`-style; null → "No supporting sentence found" |
| `LowConfidenceWarning` | — | Persistent tooltip (shown on hover/focus, cannot be dismissed) |
| `TypeMismatchBanner` | `selected, detected` | `bg-warning-subtle`: "This looks like an {detected}; you selected {selected}. Some terms may be missing." |
| `DisclaimerBanner` | — | "This is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer." |

**Design** — Panel `bg-surface border-l border-line`; rows `py-3 border-b border-line`, name `text-body text-ink`, value `text-body text-ink` (not found → `text-ink-subtle italic`), quote `border-l-2 border-brand bg-canvas p-3 text-caption text-ink-muted`; badges `rounded-sm text-caption px-2`; "Custom" badge `text-accent`; "Edited" badge `text-brand bg-brand-subtle`.

**Edge cases** — Status `error` → panel shows `ProcessError` with Retry (calls F6). Status `uploaded`/`processing` → redirect to `/contracts/new?resume=id` or show processing state with polling every 3 s (`GET /api/contracts/[id]`) up to 2 min. All terms low-confidence → summary warning at top "Most terms are low confidence — this may not be a standard {type}." Very long values → clamp 4 lines with "Show more".

---

## F8 — Document Viewer, Text Fallback & Click-to-Page (US-006, FR-06, FR-07)

**User flow**
1. Results page server component creates `signed_url` via `supabase.storage.from('contracts').createSignedUrl(file_path, 3600)` when `file_path` exists.
2. `DocumentPane` renders `PdfViewer` (signed URL) else `TextViewer` (from `contract_text`); a muted note "Showing extracted text (PDF preview unavailable)" in fallback.
3. Toolbar: page n / N with input, prev/next, zoom −/+ (50–200%), fit width, "Download PDF" (signed URL; hidden in fallback).
4. `targetPage` change → scroll page into view (`scrollIntoView({ behavior: 'smooth', block: 'start' })`), flash outline, and highlight `highlightText` in the text layer.
5. Signed URL expiry (1 h) → on PDF load error 403, call `GET /api/contracts/[id]` to get a fresh URL once.

**DB schema / tasks** — Reads `contracts.file_path`, `contracts.contract_text`, `page_count`.

**API routes** — `GET /api/contracts/[id]` (fresh `signed_url`).

**State management** — Viewer local state `{ numPages, currentPage, scale, renderedPages: Set<number> }`; IntersectionObserver lazily renders pages within ±2 of viewport and updates `currentPage`.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `DocumentPane` | `signedUrl, contractText, pageCount, targetPage, highlightText` | Chooses viewer; owns toolbar |
| `PdfViewer` | `url, targetPage, highlightText, onLoadError` | `react-pdf` `Document`/`Page` with `renderTextLayer`; worker `public/pdf.worker.min.mjs`; highlight by matching normalised text across text-layer spans and wrapping in `<mark>` |
| `TextViewer` | `text, targetPage, highlightText` | Parses `[PAGE N]` markers (`lib/pdf/page-markers.ts#splitPages`) into `<section id="page-N" aria-label="Page N">`; highlights with `<mark>`; same `targetPage` behaviour |

**Design** — Pane background `bg-canvas`; pages `bg-surface border border-line shadow-sm mx-auto my-4`; toolbar `h-11 border-b border-line bg-surface`, icon buttons `rounded-md hover:bg-canvas`; highlight `<mark>` uses `bg-warning-subtle` with `outline outline-warning`; page flash `ring-2 ring-brand` for 1.2 s.

**Edge cases** — Highlight text not found on target page → scroll only, no error. PDF with unusual fonts fails to render → automatically switch to `TextViewer` and show "Download PDF" link (PRD §3 PDF.js risk). 20-page PDF on mobile → lazy rendering, fit-width. `targetPage` > numPages → clamp. Reduced motion → instant scroll.

---

## F9 — Inline Term Editing (US-009)

**User flow**
1. Click value (or press Enter on focused row) → `InlineEditor` textarea pre-filled.
2. Enter (without Shift) or "Save" → optimistic update → `PATCH /api/key-terms/[id]`.
3. Success → "Edited" badge; tooltip on badge shows "Original AI value: {original_value}".
4. Esc or "Cancel" → revert. Failure → revert + toast "Couldn't save your edit. Try again."

**DB schema** — `key_terms.value`, `original_value`, `is_edited`, `edited_at`.

**DB tasks**
```sql
update key_terms
set original_value = coalesce(original_value, value),
    value = $2, is_edited = true, edited_at = now()
where id = $1
returning *;
```
(RLS ensures ownership; 0 rows → 404.)

**API routes** — `PATCH /api/key-terms/[id]`: `updateKeyTermSchema = { value: z.string().trim().min(1).max(2000) }`; `requireUser`; `rateLimit('edit')`; returns 200 `{ key_term }` within 2 s.

**State management** — `useKeyTerms` keeps `terms` array, `pendingIds: Set<string>`; optimistic replace + rollback on error.

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `InlineEditor` | `initialValue, onSave(value), onCancel` | Auto-focus, auto-grow textarea, char count at > 1,800, Save disabled when unchanged/empty, spinner while saving |
| `EditedBadge` | `originalValue` | Badge + tooltip with original value |

**Design** — Editor `rounded-md border border-brand ring-2 ring-brand-subtle p-2 text-body`; buttons small (`h-8`), primary `bg-brand`, ghost `text-ink-muted`.

**Edge cases** — Editing a "not found" term (value null) → allowed; `original_value` stays null and `is_edited=true`. Second edit keeps the first `original_value`. Same value submitted → no request. Re-process contract replaces edited terms (warned in F6). Export uses edited values with an "Edited" column.

---

## F10 — Contract Chat with Persistent History (US-007, US-012, FR-08, FR-09)

**User flow**
1. Chat tab → `GET /api/contracts/[id]/chat` → render history ascending (or empty state with 3 suggested questions: "Is there an auto-renewal clause?", "What happens if I breach this agreement?", "What is the governing law?").
2. User types (≤ 2,000 chars; Enter sends, Shift+Enter newline) → optimistic user bubble, typing indicator, composer disabled.
3. `POST /api/contracts/[id]/chat { message }` → assistant bubble "Based on the document, …" with `CitationChip`s for `cited_pages` → click → `targetPage` in viewer.
4. Error → danger bubble "Couldn't get an answer. Try again." + Retry (re-sends same text); draft restored if nothing was sent.

**DB schema** — `chat_sessions`, `chat_messages` (role, content, cited_pages, query_type, token counts).

**DB tasks**
1. Get or create session: `select id from chat_sessions where contract_id=$1`; if none `insert … on conflict (contract_id) do nothing returning id` (re-select on conflict).
2. Dedupe retry: if the latest message is `role='user'` with identical content and no assistant reply after it, reuse it; else `insert chat_messages (session_id, user_id, role='user', content)`.
3. History: `select role, content from chat_messages where session_id=$1 order by created_at desc limit $MAX_CHAT_HISTORY` → reverse to ascending.
4. After AI: `insert chat_messages (role='assistant', content, cited_pages, query_type, prompt_tokens, completion_tokens)`; `update chat_sessions set updated_at=now()`.
- Index `(session_id, created_at)`.

**API routes**
- `GET /api/contracts/[id]/chat` → `{ session_id, messages: [{ id, role, content, cited_pages, created_at }] }` (all messages, ascending).
- `POST /api/contracts/[id]/chat` (`maxDuration=60`): `chatMessageSchema = { message: z.string().trim().min(1).max(2000) }`; `requireUser`; `rateLimit('chat')` (30/10 min); contract must be `completed` → else `409 CONTRACT_NOT_READY`; `sanitize(message)` strips control chars; `classifyQuery(message)` → `contract|history|both`; `answerQuestion({ contractText, history, question, queryType, pageCount, userId })` in `lib/ai/chat.ts`: system prompt (`chat-v1.0`, document-only rules, "Based on the document, " prefix, `[Page X]` citations, exact not-found sentence, no legal advice), contract in `<contract>` fence (omitted only for pure `history`), history as alternating messages, `temperature 0.4`, `max_tokens 1000`, retry policy as F6; parse citations `/\[Page (\d+)\]/g`; missing citation note. Returns 200 `{ user_message, assistant_message }`; AI failure → `502 AI_UNAVAILABLE` (user message kept, no assistant row).

**State management** — `useChat(contractId, initialMessages)` → `{ messages, status: 'idle'|'sending'|'error', error, send(text), retry() }`; optimistic temp ids replaced by server ids; auto-scroll unless user scrolled up ("Jump to latest" button).

**Component spec**
| Component | Props | Behaviour |
|---|---|---|
| `ChatPanel` | `contractId, initialMessages, onNavigate` | Layout: list + composer; empty state |
| `MessageList` | `messages, onNavigate` | `role="log" aria-live="polite"`; user right-aligned, assistant left-aligned |
| `ChatMessage` | `message, onNavigate` | Renders text with `[Page X]` tokens replaced by `CitationChip`; timestamp caption |
| `CitationChip` | `page, onClick` | "Source: Page 4" button |
| `ChatComposer` | `disabled, onSend` | Auto-grow textarea, char counter near limit, send button with spinner |

**Design** — User bubble `bg-brand-subtle text-ink rounded-lg rounded-br-sm`; assistant block `bg-surface border border-line rounded-lg p-3 text-body`; citation chip `text-brand bg-brand-subtle rounded-sm text-caption`; composer `rounded-xl border border-line-strong focus-within:ring-2 focus-within:ring-brand`; footnote `text-caption text-ink-muted` "Answers are based only on this contract. Not legal advice."

**Edge cases** — Question outside the document → "I cannot find this in the document." (no citation chip, no warning note). History question ("what did you say about termination?") → `history` classification answers from prior turns. Prompt injection in question → contract fenced, system rules unchanged, output still plain text. History beyond `MAX_CHAT_HISTORY` → oldest omitted from the model, still displayed. Contract deleted while chatting → 404 → redirect to dashboard. Two tabs sending simultaneously → both persisted in order of insert.

---

## F11 — Feedback (US-010, FR-12) — Phase 2

**User flow** — Results header 👍 / 👎 → selected state; popover with optional comment (≤ 1,000) + "Send" → toast "Thanks for your feedback". Re-clicking changes rating (upsert). Existing feedback preloaded on page.

**DB schema** — `user_feedback` (user_id, contract_id, rating, comment, created_at, updated_at), unique `(user_id, contract_id)`.

**DB tasks** — `insert into user_feedback (user_id, contract_id, rating, comment) values (…) on conflict (user_id, contract_id) do update set rating=excluded.rating, comment=excluded.comment, updated_at=now() returning *`; contract ownership verified by selecting the contract first (404 otherwise).

**API routes** — `POST /api/feedback`: `feedbackSchema = { contract_id: z.string().uuid(), rating: z.enum(['up','down']), comment: z.string().trim().max(1000).optional() }`; `rateLimit('feedback')`; 200 `{ feedback }`.

**State management** — `FeedbackControl` local `{ rating, comment, status }`; initial from server props.

**Component spec** — `FeedbackControl({ contractId, initial })`: two icon toggle buttons (`aria-pressed`), popover with textarea and Send.

**Design** — Toggle `rounded-md border border-line`, active up `bg-success-subtle text-success`, active down `bg-danger-subtle text-danger`; popover `bg-surface rounded-xl shadow-lg p-4`.

**Edge cases** — Comment only whitespace → stored as null. Rating click during in-flight request → queued last-write-wins. Contract not completed → control hidden.

---

## F12 — Export Key Terms to CSV (US-011) — Phase 2

**User flow** — "Export CSV" in results header → browser downloads `{contract-name}-key-terms.csv` within 5 s; button spinner while generating.

**DB schema / tasks** — Read `contracts.name`, `status`; `key_terms` ordered by `sort_order`.

**API routes** — `GET /api/contracts/[id]/export?format=csv`: `exportQuerySchema = { format: z.literal('csv') }`; `rateLimit('export')`; contract `completed` else `409 CONTRACT_NOT_READY`; `lib/utils/csv.ts#toCsv(rows)` — UTF-8 BOM, CRLF, RFC 4180 quoting, cells starting with `= + - @` or tab prefixed with `'`; headers `Term,Value,Page,Confidence (%),Edited,Custom,Source sentence`; response headers `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="…"` (filename sanitised).

**State management** — `ExportButton` local `{ status }`; uses `fetch` → `blob()` → object URL → anchor click (so errors can be shown as toasts).

**Component spec** — `ExportButton({ contractId, disabled })`.

**Design** — Secondary button `border border-line-strong text-ink rounded-md` with `Download` icon.

**Edge cases** — Values containing commas, quotes, newlines → quoted correctly. Not-found values → empty cell. Non-ASCII names → `filename*=UTF-8''…`. PDF summary export deferred to v1.1 follow-up.

---

## F13 — Contract Deletion & Data Retention (PRD §5)

**User flow** — Dashboard row menu or results header "Delete" → `DeleteContractDialog` ("Delete '{name}'? This removes the PDF, extracted terms and chat history. This can't be undone.") → Confirm → `DELETE /api/contracts/[id]` → toast "Contract deleted" → dashboard refresh / redirect.

**DB schema** — `contracts` (cascades to `key_terms`, `custom_key_terms`, `chat_sessions` → `chat_messages`, `user_feedback`); Storage object.

**DB tasks**
1. `select id, file_path from contracts where id=$1` (RLS) → 404.
2. If `file_path`: `createAdminClient().storage.from('contracts').remove([file_path])` after asserting `file_path.startsWith(`${user.id}/`)`.
3. `delete from contracts where id=$1` (RLS).
4. Retention job (`pg_cron`, daily 03:00 UTC) in schema: function `purge_stale_contract_files()` selects contracts with `file_path is not null and last_accessed_at < now() - interval '90 days'`, deletes `storage.objects` rows for those paths, sets `file_path=null`.

**API routes** — `DELETE /api/contracts/[id]` → 204; `404 NOT_FOUND`.

**State management** — Dialog local `{ open, status }`; on success `router.refresh()` or `router.replace('/dashboard')`.

**Component spec** — `DeleteContractDialog({ contract, onDeleted })`: focus trap, Esc closes, confirm button `danger`.

**Design** — Modal `bg-surface rounded-xl p-6 shadow-lg max-w-md`; confirm `bg-danger text-surface rounded-md`; cancel ghost.

**Edge cases** — Storage removal fails → still delete DB rows, log orphan path for cleanup. Deleting while processing → allowed; process route then fails its final update (0 rows) and exits quietly. Double click → button disabled during request.

---

## F14 — Rate Limiting & Usage Limits (PRD v1.0, §5 cost)

**User flow** — User exceeding a limit sees a toast/inline message: "You're doing that too often. Try again in {n} minutes." Exceeding the monthly plan quota on process: "You've used all {quota} analyses on your {plan} plan this month."

**DB schema** — `rate_limit_events (id, user_id, action, created_at)`; `profiles.plan`, `profiles.trial_ends_at`.

**DB tasks**
- `rateLimit(userId, action)` (service role): `select count(*) from rate_limit_events where user_id=$1 and action=$2 and created_at > now() - $window`; if ≥ max → 429 with `Retry-After` = seconds until the oldest event in window expires; else `insert` event.
- Housekeeping: `pg_cron` daily `delete from rate_limit_events where created_at < now() - interval '2 days'`.
- Usage: `select count(*) from contracts where user_id=$1 and processed_at >= date_trunc('month', now())` (trial: all-time count, and `trial_ends_at > now()`), quota map `{ trial: 5, starter: 10, growth: 40, pro: Infinity }`.

**API routes** — Applied inside: upload (10/h), process (10/h + quota), chat (30/10 min), edit/feedback/export (60/10 min), login (10/15 min per IP, in-memory). Errors: `429 RATE_LIMITED`, `402 USAGE_LIMIT_REACHED`, `403 TRIAL_EXPIRED` (process only).

**State management** — Client handlers map codes to messages via `lib/utils/error-messages.ts`.

**Component spec** — No dedicated component; `Toast` + inline `ErrorState` reuse.

**Design** — Warning toast `bg-warning-subtle text-ink border border-warning rounded-md`.

**Edge cases** — Rate limiter DB failure → fail open for edit/feedback/export, fail closed (503 `SERVICE_UNAVAILABLE`) for process and chat to protect cost. Clock skew irrelevant (DB `now()`). Re-process of the same contract counts toward quota only once per month (`processed_at` already in month → no extra count).

---

## Traceability Matrix

| PRD ID | Feature(s) | API route(s) | Table(s) |
|---|---|---|---|
| US-001 / FR-01 | F1 | `/api/auth/login`, `/api/auth/logout`, `/auth/callback` | profiles |
| US-002 / FR-02 / FR-03 | F4, F6 | `/api/contracts/upload`, `/api/contracts/[id]/process` | contracts, key_terms |
| US-003 / FR-07 | F7, F8 | `/api/contracts/[id]` | key_terms |
| US-004 / FR-04 / FR-11 | F6, F7 | `/api/contracts/[id]/process` | key_terms |
| US-005 / FR-05 | F5, F6 | `/api/contracts/[id]/process` | custom_key_terms, key_terms |
| US-006 / FR-06 | F8 | `/api/contracts/[id]` | contracts (file_path, contract_text) |
| US-007 / FR-08 | F10 | `/api/contracts/[id]/chat` | chat_sessions, chat_messages |
| US-008 / FR-10 | F3 | `/api/contracts`, `/api/dashboard/stats` | contracts |
| US-009 | F9 | `/api/key-terms/[id]` | key_terms |
| US-010 / FR-12 | F11 | `/api/feedback` | user_feedback |
| US-011 | F12 | `/api/contracts/[id]/export` | key_terms |
| US-012 / FR-09 | F10 | `/api/contracts/[id]/chat` | chat_messages |
| FR-13 | All (RLS) | All | All tables |
| FR-14 | Platform schema | — | storage.buckets, storage.objects policies |
| PRD §5 retention | F13 | `DELETE /api/contracts/[id]` | contracts + cascade, storage |
| PRD v1.0 rate limiting | F14 | All authed routes | rate_limit_events, profiles |
