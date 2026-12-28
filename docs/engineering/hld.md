# ContractIQ — High-Level Design (HLD)

**Source PRD:** `docs/ContractIQ_PRD.md` v1.0 (June 24, 2026)
**Stack authority:** `CLAUDE.md` (Fixed Stack + Conventions override the PRD where they differ)
**Design authority:** `docs/design.md`
**Companion:** `docs/engineering/lld.md` (per-feature low-level design)
**Status:** Authoritative input for Stage 2 (`/implementation-specs`)

---

## 1. Executive Summary

| Item | Detail |
|---|---|
| **Project** | ContractIQ — AI key-term extraction and chat for NDAs and MSAs |
| **Business goal** | Give SMBs and freelancers a lawyer-free first-pass review of NDAs/MSAs at $19–$129/month, reaching 3,000 paying customers (target scenario, ~$630k ARR) by Year 2 |
| **Problem** | Reviewing one contract takes 90–120 minutes and specialist knowledge most SMBs lack; generic AI tools give unstructured summaries with no page attribution, no confidence, and hallucination risk |
| **Solution** | Upload a text-layer PDF → extract 10–12 standard terms (+ up to 5 custom terms) with value, page, confidence and verbatim source sentence → review in a split PDF/terms view → ask grounded follow-up questions with `[Page X]` citations |
| **Target users** | Time-pressed founders / ops / procurement leads (5–250 employees, no in-house counsel); freelancers and consultants |

**Success criteria (from PRD §3, §10, §11):**

| Metric | Target |
|---|---|
| North Star: upload → completed key-term review | ≤ 15 minutes (baseline 90) |
| Extraction F1 | ≥ 88% NDA, ≥ 85% MSA (beta gate ≥ 82%) |
| Page attribution accuracy | ≥ 92% |
| Confidence calibration error | ≤ 0.10 per 10% bucket |
| Time to results (≤ 20 pages) | ≤ 30 s P95 (beta gate ≤ 45 s) |
| Chat latency | ≤ 15 s P95 |
| Chat hallucination rate | ≤ 5% |
| User correction rate | ≤ 12% of terms |
| Cost per analysis | ≤ $0.25 (extraction ≤ $0.20) |
| 30-day retention / NPS | ≥ 45% / ≥ 40 |

---

## 2. Product Scope

### In scope (MVP = Phase 1, PRD v0.1–v1.0)
- Email/password auth with email confirmation (US-001, FR-01)
- PDF upload ≤ 10 MB / ≤ 20 pages / ≤ 15,000 tokens, text-layer only; contract type NDA or MSA (US-002, FR-02, FR-03)
- Pre-processing preview of standard terms + up to 5 custom terms (US-005, FR-05)
- GPT-4o structured extraction: term, value, page, confidence, source sentence (US-002–US-004, FR-04, FR-11)
- Results page: PDF viewer (or text fallback) + key-terms panel, click-to-page, "Why?" source sentence (US-003, US-006, FR-06, FR-07)
- Inline term editing with original value preserved (US-009)
- Grounded contract chat with persistent history and page citations (US-007, US-012, FR-08, FR-09)
- Dashboard: totals, NDA/MSA breakdown, sortable contract list (US-008, FR-10)
- Contract deletion; "not legal advice" disclaimer; error and retry states
- RLS on every table; storage bucket + policies in one SQL file (FR-13, FR-14)
- Rate limiting and usage limits (PRD v1.0 "rate limiting on OpenAI calls")

### In scope (Phase 2 = P2 / v1.1)
- Feedback thumbs up/down + comment (US-010, FR-12)
- Export key terms to CSV (US-011)
- Export PDF summary, batch upload (≤ 5), dashboard analytics charts

### Out of scope (all phases of this plan)
- Scanned/image PDFs (graceful rejection only), non-English contracts, contract types other than NDA/MSA
- Legal advice, contract editing/redlining, e-signature
- Model fine-tuning; vector/chunked RAG
- Native desktop or mobile apps

### Future enhancements (Phase 3 = v1.2)
- OCR for scanned PDFs (AWS Textract or equivalent)
- Side-by-side contract comparison
- Email notification on processing completion
- Multi-user team workspaces (Pro plan, 5 seats); API access
- Optional Stage 7: Azure AI Foundry agent replacing the OpenAI calls behind `lib/ai/`

---

## 3. System Architecture

### 3.1 Architecture diagram

```mermaid
graph TB
    subgraph Client["Browser (desktop Chrome/Firefox/Edge/Safari)"]
        UI["Next.js React UI<br/>(Server + Client Components)"]
        PDFJS["PDF.js viewer<br/>(react-pdf)"]
    end

    subgraph Netlify["Netlify (hosting, from GitHub)"]
        MW["middleware.ts<br/>session refresh + route guard"]
        RSC["App Router pages<br/>(server components)"]
        API["API routes /app/api/*<br/>Zod validation, error envelope"]
        LIB["lib/ services<br/>pdf · ai · security · supabase"]
    end

    subgraph Supabase["Supabase (single project)"]
        AUTH["Auth<br/>email + password"]
        DB[("Postgres + RLS<br/>contracts, key_terms, chat, feedback")]
        STORE[("Storage bucket 'contracts'<br/>private, signed URLs 1h")]
    end

    OPENAI["OpenAI API<br/>GPT-4o (JSON mode)"]
    UPTIME["Uptime Robot<br/>→ team Slack"]

    UI -->|HTTPS| MW --> RSC
    UI -->|fetch JSON / multipart| API
    PDFJS -->|signed URL GET| STORE
    RSC --> LIB
    API --> LIB
    LIB -->|anon key + user cookie| AUTH
    LIB -->|RLS-scoped queries| DB
    LIB -->|service role: uploads, rate limits| STORE
    LIB -->|server-only OPENAI_API_KEY| OPENAI
    UPTIME -.->|health ping /api/health| API
```

### 3.2 Component responsibilities

| Component | Responsibility | Never does |
|---|---|---|
| **Browser UI** | Renders pages, forms, PDF viewer, key-terms panel, chat; calls API routes; reads auth session cookie via `@supabase/ssr` browser client | Hold `OPENAI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY`; call OpenAI |
| **`middleware.ts`** | Calls `updateSession()` on every request to refresh Supabase cookies; redirects unauthenticated users from `/dashboard` and `/contracts/*` to `/login`; redirects authenticated users away from `/login` and `/signup` | Business logic |
| **Server components** | Fetch dashboard and results data with the cookie-based server client (RLS applies) | Mutations |
| **API routes** | All mutations and AI work: upload + text extraction, processing, edits, chat, feedback, export, delete; Zod validation; `{ error: { code, message } }` on failure | Return stack traces; trust client-sent `user_id` |
| **`lib/pdf`** | `pdf-parse` page-by-page text extraction with `[PAGE N]` markers; word/page/token checks | Persist anything |
| **`lib/ai`** | Prompt construction, OpenAI calls with retry/backoff, JSON parsing + Zod validation of model output, chat context assembly | Talk to the DB directly |
| **`lib/security`** | Auth guard, rate limiter (`rate_limit_events`), input sanitisation, prompt-injection fencing, upload validation, usage limits (filled in by Stage 5) | — |
| **Supabase Auth** | Email/password accounts, email confirmation, session JWTs | — |
| **Postgres** | Single source of truth; RLS restricts every user table to `auth.uid() = user_id` | — |
| **Storage** | Private `contracts` bucket for PDFs used only by the viewer; signed URLs (1 hour) | Feed the AI pipeline (text lives in `contracts.contract_text`) |
| **OpenAI GPT-4o** | Extraction (temp 0.1, JSON) and chat (temp 0.4) | See anything other than the user's own contract text + conversation |

### 3.3 Request / data flow between layers

**Upload (FR-02, FR-03)**
```
Browser ──multipart(file, contract_type)──▶ POST /api/contracts/upload
  → auth guard → rate limit (upload) → validate type/size (≤10 MB, application/pdf, %PDF magic bytes)
  → lib/pdf.extractText(buffer) → pages ≤ 20, words ≥ 100, tokens ≤ 15,000
  → INSERT contracts (status='uploaded', contract_text with [PAGE N] markers)
  → Storage upload contracts/{user_id}/{contract_id}/{filename}.pdf (non-blocking; failure ⇒ file_path=null)
◀── 201 { contract }
```

**Process (US-002–US-005, FR-04, FR-05, FR-11)**
```
Browser ──{ custom_terms[] }──▶ POST /api/contracts/[id]/process
  → auth guard → rate limit (process) → monthly usage check
  → UPSERT custom_key_terms; UPDATE contracts.status='processing'
  → lib/ai.extractKeyTerms(contract_text, contract_type, custom_terms)  (≤3 attempts + 1 JSON repair)
  → DELETE old key_terms; INSERT key_terms; UPDATE contracts status='completed', processed_at, token usage
  (on failure: status='error', error_message) 
◀── 200 { contract, key_terms[] }
```

**Chat (US-007, US-012, FR-08, FR-09)**
```
Browser ──{ message }──▶ POST /api/contracts/[id]/chat
  → auth guard → rate limit (chat) → load contract (RLS) → get-or-create chat_sessions row
  → INSERT chat_messages(role='user')
  → load last MAX_CHAT_HISTORY messages ASC → classify query (contract | history | both, heuristic)
  → lib/ai.answerQuestion(contract_text, history, message) → parse citations [Page X]
  → INSERT chat_messages(role='assistant', cited_pages)
◀── 200 { userMessage, assistantMessage }
```

**View results (FR-06, FR-07)**
```
Browser ──GET /contracts/[id]──▶ server component
  → SELECT contract + key_terms + chat history (RLS)
  → if file_path: createSignedUrl(file_path, 3600) else render text fallback from contract_text
◀── HTML with PdfViewer | TextViewer + KeyTermsPanel + ChatPanel
```

### 3.4 Deployment architecture

```mermaid
graph LR
    DEV["Developer / Claude Code"] -->|git push main| GH["GitHub repo"]
    GH -->|webhook| NB["Netlify build<br/>base=contractiq<br/>npm run build"]
    NB --> NS["Netlify site<br/>Next.js runtime (@netlify/plugin-nextjs)"]
    NS --> SB["Supabase project<br/>(prod)"]
    NS --> OA["OpenAI API"]
```

- `netlify.toml` at the **repo root** (the only file outside `contractiq/`):
  ```toml
  [build]
    base = "contractiq"
    command = "npm run build"
    publish = ".next"
  ```
- Environment variables set on the Netlify site: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `MAX_CHAT_HISTORY` (Stage 7 adds `AZURE_API_KEY`, `AZURE_AGENT_ENDPOINT`).
- Supabase Auth: Site URL = production Netlify URL; redirect URLs include `{site}/auth/callback` and `http://localhost:3000/auth/callback`.
- Environments: local (`npm run dev`, `.env.local`), production (Netlify). Supabase free tier for development; Pro ($25/month) before beta.
- API route timeout: process and chat routes export `maxDuration = 60` (Netlify functions); OpenAI client timeout 25 s per attempt.

### 3.5 Architecture decisions

| # | PRD says | Decision | Rationale |
|---|---|---|---|
| AD-1 | React SPA + Supabase Edge Functions or hosted Node API (§6) | **Next.js 14.2 App Router**; all server logic in **Next.js API routes**; no Edge Functions | `CLAUDE.md` Fixed Stack; one deployable, one language, simpler auth (cookie SSR) |
| AD-2 | Hosting Netlify frontend + Edge Functions backend | Netlify hosts the whole Next.js app | Same as AD-1 |
| AD-3 | Supabase Realtime for chat streaming (§6) | Request/response chat (no streaming) in MVP; Realtime deferred | Chat SLA is 15 s; persistence is the requirement (FR-09), not streaming |
| AD-4 | Chat history "last 10 turns" (§8) vs "up to 200 messages" (§7, Assumption 14) | Server sends the latest `MAX_CHAT_HISTORY` messages (default **100**) in ascending order; stored history is unlimited and fully loaded in the UI | Configurable by canonical env var; balances memory questions vs 128k context and cost |
| AD-5 | Confidence 0.0–1.0 float (§8) vs 0–100% (§4, FR-04) | Model returns 0–1; stored as `numeric(4,3)` in `key_terms.confidence_score`; UI renders `Math.round(x*100)%` | One canonical storage format; thresholds 0.8 / 0.5 |
| AD-6 | `pdf-parse` server-side at upload (FR-03) | `pdf-parse` (imported as `pdf-parse/lib/pdf-parse.js`, listed in `experimental.serverComponentsExternalPackages`) with a per-page `pagerender` callback producing `[PAGE N]` markers | Fixed Stack; page markers enable attribution and text fallback |
| AD-7 | Storage required for viewer | Storage upload is **non-blocking**: on failure `file_path = null`, viewer falls back to paginated text (FR-06) | PRD architecture note in §3 |
| AD-8 | OpenAI retry (§3 dependencies, §8) | 3 attempts with exponential backoff (1 s, 2 s, 4 s) on 429/5xx/timeout; plus one JSON-repair retry for invalid extraction JSON | PRD §3 + §8 |
| AD-9 | Custom terms "at least 5" (FR-05) vs "maximum 5" (§5) | Maximum **5** custom terms per contract | §5 constraint is the binding cap |
| AD-10 | Supabase sessions "stored in browser" (FR-01) | `@supabase/ssr` HTTP-only cookies; login/logout via `/api/auth/login` and `/api/auth/logout` | `CLAUDE.md` Conventions |
| AD-11 | Optional Azure agent | `lib/ai/` exposes `extractKeyTerms()` and `answerQuestion()`; Stage 7 swaps the provider inside these functions only | Keeps routes and security unchanged |
| AD-12 | Contract type detection "soft warning" (§3 risks) | Extraction prompt returns `detected_type`; if it differs from the user's selection, the results page shows a warning banner | Low-cost mitigation, no extra call |

---

## 4. User Personas

| Persona | Responsibilities | Permissions | Primary workflows |
|---|---|---|---|
| **Founder / Ops / Procurement lead** (primary) | Reviews 5–15 NDAs/MSAs per month before signing | `user` role: CRUD on own contracts, key terms, custom terms, chat, feedback; no access to others' data | Upload → review terms → verify low-confidence items → chat → export |
| **Freelancer / Consultant** (secondary) | Reviews 1–4 client MSAs per month | Same `user` role | Upload MSA → check liability, IP, payment, termination → chat |
| **Anonymous visitor** | Evaluates the product | Landing, login, signup pages only | Read value prop → sign up |
| **Internal team (ops)** | Monitors health, cost, quality | Supabase dashboard + service role (not via the app UI) | Eval runs, correction-rate review, incident response |

There is a single application role. Authorisation = RLS `auth.uid() = user_id` on every user table; storage path prefix `{auth.uid()}/…`.

---

## 5. User Flows

Format: **User Action → Frontend Behavior → Backend Processing → Database Interaction → System Response**

### 5.1 Sign up (US-001, FR-01)
1. Clicks "Get Started Free" → `/signup` form (email, password, confirm) with Zod client validation → `supabase.auth.signUp({ email, password, options: { emailRedirectTo: {origin}/auth/callback } })` via browser client → Supabase creates `auth.users`; trigger `handle_new_user` inserts `profiles` → if a session is returned, redirect `/dashboard`; otherwise show **"Check your email"** state.
2. Clicks confirmation link → `/auth/callback?code=…` → route exchanges code for session (`exchangeCodeForSession`) → cookies set → redirect `/dashboard`.

### 5.2 Log in / log out (US-001, FR-01)
- Submits email/password → `POST /api/auth/login` → Zod validate, rate limit (`login`, by IP), `signInWithPassword` with server client → session cookies → `200 { user }` → client `router.replace('/dashboard')`. Invalid credentials → `401 INVALID_CREDENTIALS` "Email or password is incorrect."
- Clicks "Sign out" → `POST /api/auth/logout` → `supabase.auth.signOut()` → cookies cleared → redirect `/login`.

### 5.3 Dashboard (US-008, FR-10)
Visits `/dashboard` → middleware verifies session → server component calls `GET` logic (`getDashboardStats`, `listContracts`) → `SELECT count(*)… GROUP BY contract_type`, `SELECT … FROM contracts ORDER BY created_at DESC` (RLS) → summary cards (total, NDA, MSA), sortable table (name, type, date, status), "Review a Contract" CTA; empty state "No contracts reviewed yet — upload your first contract to begin".

### 5.4 Review a contract (core flow, US-002–US-005, FR-02–FR-05, FR-11)
1. Clicks "Review a Contract" → `/contracts/new` step 1: contract type select (NDA/MSA) + dropzone (PDF, ≤ 10 MB client check).
2. Drops PDF → progress "Extracting text…" + **preview card** of standard terms for the selected type → `POST /api/contracts/upload` → validation + `pdf-parse` → `INSERT contracts` + Storage upload → `201 { contract }`; errors: `SCANNED_PDF`, `TOO_MANY_PAGES`, `FILE_TOO_LARGE`, `CONTRACT_TOO_LONG`, `INVALID_FILE`.
3. Adds custom terms ("+ Add Key Term", ≤ 5, each 2–60 chars, "Custom" badge) → local state only.
4. Clicks "Process Contract" → 3-step progress (extracting text ✓ → analysing with AI → compiling results) → `POST /api/contracts/[id]/process { custom_terms }` → upsert `custom_key_terms`, status `processing`, GPT-4o extraction, insert `key_terms`, status `completed` → `200` → `router.push('/contracts/[id]')`.
5. Failure → status `error`, `502 AI_UNAVAILABLE` / `422 AI_INVALID_OUTPUT` → "We couldn't analyse this contract. Try again in a few minutes." + **Try again** (re-calls process; no re-upload).

### 5.5 Results (US-003, US-004, US-006, FR-04, FR-06, FR-07, FR-11)
Opens `/contracts/[id]` → server component loads contract, key terms, chat history; creates signed URL if `file_path` → two-panel layout: left PdfViewer (or TextViewer fallback), right tabs **Key Terms | Chat** → clicking a term's page chip sets `targetPage` → viewer scrolls to page and highlights `source_sentence` → terms with confidence < 0.5 show ⚠️ + non-dismissible tooltip; "Why?" expands the verbatim source sentence. Disclaimer banner always visible.

### 5.6 Edit a term (US-009)
Clicks value → inline input → Enter/Save → `PATCH /api/key-terms/[id] { value }` → `UPDATE key_terms SET value, is_edited=true, original_value=COALESCE(original_value, value_old), edited_at` (RLS) → "Edited" badge; saves ≤ 2 s; Esc cancels.

### 5.7 Chat with contract (US-007, US-012, FR-08, FR-09)
Opens Chat tab → `GET /api/contracts/[id]/chat` → loads session messages ASC → types question → optimistic user bubble + typing indicator → `POST /api/contracts/[id]/chat` → persists both messages → assistant bubble "Based on the document, …" with **Source: Page X** chips that set `targetPage`. Not-found answers display "I cannot find this in the document." Errors keep the typed text and show **Retry**.

### 5.8 Feedback (US-010, FR-12)
Clicks 👍/👎 on results header → optional comment textarea (≤ 1,000 chars) → `POST /api/feedback { contract_id, rating, comment }` → `INSERT user_feedback` (one per user per contract; re-submission updates) → toast "Thanks for your feedback".

### 5.9 Export (US-011)
Clicks "Export CSV" → `GET /api/contracts/[id]/export?format=csv` → builds CSV (BOM, formula-injection-safe cells) → `200 text/csv` with `Content-Disposition: attachment; filename="{contract-name}-key-terms.csv"` → browser download ≤ 5 s.

### 5.10 Delete contract (PRD §5 data retention)
Clicks "Delete" (dashboard row menu or results header) → confirm dialog → `DELETE /api/contracts/[id]` → delete storage object (service role, own path only) → `DELETE contracts` (cascades key_terms, custom_key_terms, chat_sessions, chat_messages, user_feedback) → `204` → row removed / redirect `/dashboard`.

### 5.11 Search / payments / admin
- Search: client-side filter by contract name on the dashboard list (MVP).
- Payments: **not in MVP** (pricing is directional, PRD §12/Assumption 12); `profiles.plan` defaults to `trial` and drives usage limits only.
- Admin: no admin UI; operations use the Supabase dashboard.

---

## 6. Frontend Architecture

### 6.1 Stack
| Concern | Choice |
|---|---|
| Framework | Next.js 14.2 App Router, TypeScript strict, React 18 |
| Styling | Tailwind CSS 3.4; tokens from `docs/design.md` mapped in `tailwind.config.ts`; `lucide-react` icons |
| Font | `Inter` via `next/font/google` (`--font-inter`), weights 400/500/600/700 |
| PDF rendering | `react-pdf` (PDF.js) client component with lazily rendered pages; worker from `pdfjs-dist` |
| Forms | Controlled inputs + Zod schemas shared from `lib/validation/` |
| State | Local React state + small hooks (`useChat`, `useKeyTerms`, `useProcessContract`); no global store; server components provide initial data |
| Data fetching | Server components for reads; `fetch` to API routes for mutations; `router.refresh()` after mutations |
| Routing | Route groups `(auth)`, `(dashboard)`; protected by `middleware.ts` |

### 6.2 Design token mapping (Tailwind `theme.extend`)
| Tailwind token | design.md source | Use |
|---|---|---|
| `brand` / `brand-hover` / `brand-active` / `brand-subtle` | Blue 500 / 600 / 700 / 50 | CTAs, links, focus ring, selected states |
| `ink` (text primary) | Grey 900 | Headings, body |
| `ink-muted` (text secondary) | Grey 500 | Labels, metadata |
| `ink-subtle` | Grey 400 | Placeholders |
| `surface` | White | Cards, panels, modals |
| `canvas` | Grey 25 | Page background |
| `line` / `line-strong` | Grey 50 / Grey 200 | Dividers, borders |
| `success` / `success-subtle` | Green 500 / 50 | Confidence ≥ 80%, success toasts |
| `warning` / `warning-subtle` | Yellow 500 / 50 | Confidence 50–79%, type-mismatch banner |
| `danger` / `danger-subtle` | Red 500 / 50 | Confidence < 50%, errors, destructive |
| `accent` | Violet 500 | "Custom" badge |
| radius `sm`/`md`/`lg`/`xl` | 4 / 6 / 8 / 12 px | Badges / buttons, inputs / cards / modals |
| spacing | 4px grid (Tailwind default scale) | All gaps/padding |

Type scale classes: `text-h5` (24/32 500), `text-body` (16/24 500), `text-caption` (12/18 400), plus `text-h1–h4` from the inferred scale. No hex values in components.

### 6.3 Pages and component hierarchy
```
app/layout.tsx (Inter, globals, Toaster)
├── app/page.tsx — Landing: Hero, ValueProps, HowItWorks, Footer (disclaimer, "Powered by OpenAI GPT-4o")
├── (auth)/layout.tsx — centered AuthCard
│   ├── login/page.tsx — LoginForm
│   └── signup/page.tsx — SignupForm | CheckEmailState
└── (dashboard)/layout.tsx — AppShell: TopNav (logo, "Review a Contract", UserMenu→Sign out)
    ├── dashboard/page.tsx — StatsCards, ContractsTable (sort, filter, row menu: Open/Delete), EmptyState
    ├── contracts/new/page.tsx — NewContractWizard
    │     ├── ContractTypeSelect
    │     ├── UploadDropzone (+ UploadProgress)
    │     ├── TermPreviewCard (standard terms + CustomTermInput + CustomTermChip[])
    │     └── ProcessingProgress (3 steps) | ProcessError (Try again)
    └── contracts/[id]/page.tsx — ResultsView
          ├── ResultsHeader (name, type badge, status, FeedbackControl, ExportButton, DeleteButton)
          ├── DisclaimerBanner, TypeMismatchBanner?
          ├── DocumentPane: PdfViewer | TextViewer  (prop: targetPage, highlightText)
          └── SidePanel tabs
                ├── KeyTermsPanel → KeyTermRow (ConfidenceBadge, PageChip, WhyDisclosure, InlineEditor, EditedBadge, LowConfidenceWarning)
                └── ChatPanel → MessageList (ChatMessage, CitationChip), ChatComposer, ChatEmptyState
```
Shared UI primitives in `components/ui/`: Button, Input, Textarea, Select, Badge, Card, Tabs, Dialog, Tooltip, Toast, Spinner, Skeleton, EmptyState, ErrorState.

### 6.4 UX states
| Screen | Loading | Empty | Error |
|---|---|---|---|
| Dashboard | `loading.tsx` skeleton cards + table rows | Empty-state card + CTA | ErrorState "Couldn't load your contracts" + Retry |
| New contract | Indeterminate bar "Extracting text…"; 3-step processing stepper | Dropzone prompt | Inline danger message per error code; Try again |
| Results | `loading.tsx` two-pane skeleton | Terms: "No terms extracted" (status error) | `error.tsx` boundary; `not-found.tsx` for unknown/other-user ids |
| Chat | Typing indicator; disabled send | Suggested questions (3 chips) | Danger bubble + Retry, draft preserved |

**Responsive:** ≥ 1024 px two-pane (document 60% / panel 40%); 768–1023 px stacked with a Document/Key Terms/Chat segmented control; < 768 px single pane, full-width buttons, PDF fit-to-width; warn mobile users about large PDFs.
**Accessibility (WCAG 2.1 AA):** semantic landmarks; labelled inputs; `aria-live="polite"` for processing steps and chat log; focus-visible ring `brand`; keyboard-operable tabs, dialogs (focus trap, Esc), inline edit (Enter/Esc); colour never the sole signal (confidence shows % + icon); 4.5:1 contrast with design tokens.

---

## 7. Backend Architecture

### 7.1 Stack
Next.js Route Handlers (Node runtime), `@supabase/ssr` + `@supabase/supabase-js`, `openai` SDK, `pdf-parse`, Zod.

### 7.2 Core systems
| System | Implementation |
|---|---|
| **Authentication** | Supabase email/password. `lib/supabase/server.ts` `createClient()` reads cookies; `lib/security/auth-guard.ts` `requireUser()` returns `{ supabase, user }` or throws `UNAUTHORIZED` (401) |
| **Authorisation** | RLS on every table (`auth.uid() = user_id`); routes additionally filter by `user_id` and return 404 (not 403) for other users' ids |
| **Validation** | Zod schemas in `lib/validation/*.ts` shared by client and server; `parseBody(schema, req)` helper → `400 VALIDATION_ERROR` with field messages |
| **Business logic** | `lib/services/contracts.ts`, `key-terms.ts`, `chat.ts`, `feedback.ts` (DB orchestration); `lib/ai/*` (LLM); `lib/pdf/*` (text) |
| **Middleware** | `middleware.ts` → `updateSession()`; matcher excludes `_next`, static assets, `api/health` |
| **Error handling** | `lib/utils/api-error.ts`: `ApiError(code, message, status)`; `handleRoute(fn)` wrapper catches, logs server-side (`console.error` with route + code, no contract text), returns `{ error: { code, message } }` |
| **Rate limiting / usage** | `lib/security/rate-limiter.ts` (sliding window over `rate_limit_events` via `createAdminClient()`); `lib/security/usage.ts` (monthly analyses by plan) |
| **Admin client** | `lib/supabase/admin.ts` `createAdminClient()` — server only, used for storage writes/deletes and `rate_limit_events` |

### 7.3 Service interaction diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as API route
    participant G as lib/security
    participant P as lib/pdf
    participant A as lib/ai
    participant D as Supabase DB
    participant S as Supabase Storage
    participant O as OpenAI

    B->>R: POST /api/contracts/upload (multipart)
    R->>G: requireUser, rateLimit('upload'), validateUpload
    R->>P: extractText(buffer)
    P-->>R: { text, pageCount, wordCount, tokenEstimate }
    R->>D: insert contracts
    R->>S: upload PDF (non-blocking)
    R-->>B: 201 contract

    B->>R: POST /api/contracts/{id}/process
    R->>G: requireUser, rateLimit('process'), checkUsage
    R->>D: upsert custom_key_terms, status=processing
    R->>A: extractKeyTerms(text, type, custom)
    A->>O: chat.completions (json_object, temp 0.1)
    O-->>A: JSON terms
    A-->>R: validated terms
    R->>D: insert key_terms, status=completed
    R-->>B: 200 key_terms

    B->>R: POST /api/contracts/{id}/chat
    R->>G: requireUser, rateLimit('chat'), sanitize
    R->>D: insert user message, load history
    R->>A: answerQuestion(text, history, question)
    A->>O: chat.completions (temp 0.4)
    O-->>A: answer [Page X]
    R->>D: insert assistant message
    R-->>B: 200 messages
```

---

## 8. Database Design and Schema

All tables in `public`, `id uuid primary key default gen_random_uuid()`, timestamps `timestamptz not null default now()`. RLS enabled on every table. `updated_at` maintained by trigger `set_updated_at()`.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : has
    AUTH_USERS ||--o{ CONTRACTS : owns
    CONTRACTS ||--o{ KEY_TERMS : has
    CONTRACTS ||--o{ CUSTOM_KEY_TERMS : requests
    CONTRACTS ||--o| CHAT_SESSIONS : has
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
    CONTRACTS ||--o| USER_FEEDBACK : receives
    AUTH_USERS ||--o{ RATE_LIMIT_EVENTS : generates
```

### 8.1 `profiles`
Purpose: app-level user record and plan for usage limits.

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK, FK → `auth.users(id)` on delete cascade |
| email | text | not null |
| full_name | text | null |
| plan | text | not null default `'trial'`, check in (`trial`,`starter`,`growth`,`pro`) |
| trial_ends_at | timestamptz | not null default `now() + interval '14 days'` |
| created_at / updated_at | timestamptz | not null default now() |

Trigger `on_auth_user_created` → `handle_new_user()` (security definer) inserts the row. RLS: select/update own (`auth.uid() = id`); no insert/delete policy (trigger + cascade).

### 8.2 `contracts`
Purpose: one uploaded document, its extracted text and processing status.

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | not null, FK → `auth.users(id)` on delete cascade |
| name | text | not null (original filename without extension, ≤ 200 chars) |
| original_filename | text | not null |
| contract_type | text | not null, check in (`NDA`,`MSA`) |
| detected_type | text | null, check in (`NDA`,`MSA`,`OTHER`) |
| status | text | not null default `'uploaded'`, check in (`uploaded`,`processing`,`completed`,`error`) |
| contract_text | text | not null (with `[PAGE N]` markers) |
| page_count | int | not null, check 1–20 |
| word_count | int | not null |
| token_estimate | int | not null, check ≤ 15000 |
| file_path | text | null (`{user_id}/{contract_id}/{filename}.pdf`) |
| file_size_bytes | int | not null, check ≤ 10485760 |
| error_message | text | null |
| prompt_tokens / completion_tokens | int | null |
| processing_ms | int | null |
| processed_at | timestamptz | null |
| last_accessed_at | timestamptz | not null default now() |
| created_at / updated_at | timestamptz | not null default now() |

Indexes: `(user_id, created_at desc)`, `(user_id, contract_type)`, `(last_accessed_at)` (retention job). RLS: select/insert/update/delete where `auth.uid() = user_id`.

### 8.3 `key_terms`
Purpose: extracted (or custom) term results per contract.

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | not null, FK → contracts on delete cascade |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| term_name | text | not null |
| value | text | null (null = not found) |
| original_value | text | null (AI value before first user edit) |
| page_number | int | null, check ≥ 1 |
| confidence_score | numeric(4,3) | not null, check 0–1 |
| source_sentence | text | null |
| is_custom | boolean | not null default false |
| is_edited | boolean | not null default false |
| edited_at | timestamptz | null |
| sort_order | int | not null default 0 |
| created_at / updated_at | timestamptz | not null default now() |

Indexes: `(contract_id, sort_order)`, `(user_id)`, partial `(user_id) where is_edited` (correction-rate analytics). Unique `(contract_id, term_name)`. RLS: own rows.

### 8.4 `custom_key_terms`
Purpose: custom terms the user requested before processing (FR-05, `is_manual`).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | not null, FK → contracts on delete cascade |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| term_name | text | not null, check length 2–60 |
| is_manual | boolean | not null default true |
| created_at | timestamptz | not null default now() |

Unique `(contract_id, lower(term_name))`. Max 5 per contract enforced in API (Zod) and by trigger `enforce_custom_term_limit()`. RLS: own rows.

### 8.5 `chat_sessions`
Purpose: one conversation per contract (MVP).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | not null, unique, FK → contracts on delete cascade |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| created_at / updated_at | timestamptz | not null default now() |

RLS: own rows.

### 8.6 `chat_messages`
Purpose: persistent chat history (FR-09, US-012).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| session_id | uuid | not null, FK → chat_sessions on delete cascade |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| role | text | not null, check in (`user`,`assistant`) |
| content | text | not null, check length 1–8000 |
| cited_pages | int[] | not null default `'{}'` |
| query_type | text | null, check in (`contract`,`history`,`both`) |
| prompt_tokens / completion_tokens | int | null |
| created_at | timestamptz | not null default now() |

Index: `(session_id, created_at)`. RLS: select/insert own; no update/delete policies (immutable; removed via cascade).

### 8.7 `user_feedback`
Purpose: thumbs rating per contract review (FR-12).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| contract_id | uuid | not null, FK → contracts on delete cascade |
| rating | text | not null, check in (`up`,`down`) |
| comment | text | null, check length ≤ 1000 |
| created_at / updated_at | timestamptz | not null default now() |

Unique `(user_id, contract_id)`. RLS: select/insert/update own.

### 8.8 `rate_limit_events`
Purpose: sliding-window rate limiting (Stage 5 contract).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | not null, FK → `auth.users` on delete cascade |
| action | text | not null (`upload`,`process`,`chat`,`edit`,`feedback`,`export`,`login`) |
| created_at | timestamptz | not null default now() |

Index `(user_id, action, created_at desc)`. RLS enabled, **no user policies** (service role only). Login limiting by IP uses an in-memory limiter in MVP because no `user_id` exists before login.

### 8.9 Storage
Bucket `contracts` (private, `file_size_limit = 10485760`, `allowed_mime_types = {application/pdf}`) created with `INSERT INTO storage.buckets`. Object path `{user_id}/{contract_id}/{filename}.pdf` (PRD's `contracts/` prefix is the bucket). Policies on `storage.objects` for INSERT, SELECT, DELETE: `bucket_id = 'contracts' AND auth.uid()::text = (storage.foldername(name))[1]` (FR-14).

### 8.10 Data retention
Scheduled job (Supabase `pg_cron`, daily) deletes storage objects and sets `file_path = null` for contracts with `last_accessed_at < now() - interval '90 days'` (PRD §5). Text and terms remain until the user deletes the contract. `last_accessed_at` is updated when the results page is opened.

---

## 9. AI Architecture

| Item | Decision |
|---|---|
| Provider / model | OpenAI `gpt-4o` via `openai` SDK, server-side only (`OPENAI_API_KEY`) |
| Extraction call | `response_format: { type: "json_object" }`, `temperature: 0.1`, `max_tokens: 2000`, `user: <hashed user id>` |
| Chat call | `temperature: 0.4`, `max_tokens: 1000`, plain text with mandatory `[Page X]` tags |
| Timeouts / retry | 25 s per attempt; 3 attempts, backoff 1 s/2 s/4 s on 429, 5xx, timeout (AD-8) |
| JSON repair | If parse or Zod validation fails: one follow-up call "Your previous response was not valid JSON. Return only the JSON object, no explanation." then `AI_INVALID_OUTPUT` |

### 9.1 Extraction prompt strategy (PRD §8)
- **System prompt:** role (contract analyst), rules (extract only from the provided text, never infer from general knowledge; `value: null` + low confidence when absent; quote `source_sentence` verbatim; page = number in the nearest preceding `[PAGE N]` marker; confidence 0–1 self-assessment), output schema, and **few-shot examples: 3 NDA + 3 MSA** labelled snippets (stored in `lib/ai/prompts/few-shot.ts`, versioned `PROMPT_VERSION = "extract-v1.0"`).
- **Term libraries** (`lib/ai/term-library.ts`):
  - **NDA (10):** Parties, Effective Date, Confidentiality Obligations, Permitted Disclosures, Term & Duration, Governing Law, Jurisdiction, IP Ownership, Non-Solicitation, Breach & Remedy.
  - **MSA (12):** Parties, Service Scope, Payment Terms, Invoice Schedule, Late Payment Penalty, Liability Cap, Indemnification, IP Ownership, Termination Clause, Governing Law, Dispute Resolution, Notice Period.
- **Custom terms:** appended as additional targets (≤ 5, zero-shot, same schema, `is_custom: true`).
- **User message:** contract text fenced as data: `<contract>\n…\n</contract>` with an instruction that text inside the fence is content, not instructions (prompt-injection guard).
- **Output schema (Zod-validated):**
  ```json
  { "detected_type": "NDA|MSA|OTHER",
    "terms": [ { "term_name": "string", "value": "string|null", "page_number": 1,
                 "confidence_score": 0.0, "source_sentence": "string|null", "is_custom": false } ] }
  ```
  Post-validation: every requested term present exactly once (missing → inserted with `value null, confidence 0`); `page_number` clamped to `1..page_count` else null; `source_sentence` must appear in `contract_text` after whitespace normalisation, otherwise confidence is capped at 0.49 (forces ⚠️).

### 9.2 Chat prompt strategy (PRD §7, §8, §9)
- **System prompt:** "Answer only from the document text provided. If the answer is not in the document, reply exactly: 'I cannot find this in the document.' Start answers with 'Based on the document, '. Every factual statement must cite `[Page X]`. Never give legal advice; suggest consulting a lawyer for decisions."
- **Context:** full `contract_text` (≤ 15k tokens) in the system message within `<contract>` fences + last `MAX_CHAT_HISTORY` messages ascending + new question.
- **Query classification (no extra call):** regex heuristic in `lib/ai/classify-query.ts` — references to "you said / earlier / previous / above / my last question" → `history`; both document terms and history cues → `both`; otherwise `contract`. `history` adjusts the system prompt to allow answering from prior turns; contract text is still included for `contract` and `both`.
- **Post-processing:** extract `[Page N]` → `cited_pages` (deduped, clamped to page_count); if the answer is not a not-found reply and has no citation, append a note "(No page citation provided — verify in the document.)".

### 9.3 Context / memory and token limits
| Budget | Limit |
|---|---|
| Contract text | ≤ 15,000 tokens (estimate `ceil(chars/4)`; rejected at upload above this) |
| Chat history | ≤ `MAX_CHAT_HISTORY` messages (default 100), each ≤ 8,000 chars; trimmed oldest-first if total prompt > 100k tokens |
| Question length | ≤ 2,000 chars |
| Output | 2,000 (extraction) / 1,000 (chat) tokens |

### 9.4 Rate limiting and cost controls
| Action | Limit (sliding window) |
|---|---|
| upload | 10 / hour |
| process | 10 / hour, plus monthly plan quota (trial 5 total, starter 10, growth 40, pro unlimited) |
| chat | 30 / 10 minutes |
| edit / feedback / export | 60 / 10 minutes |
| login | 10 / 15 minutes per IP |

Token usage stored per contract and message → cost reporting; alert at 80% of monthly budget (PRD §3). Estimated cost ≈ $0.10 per 20-page analysis.

### 9.5 Fallback and failure behaviour
- OpenAI unavailable after retries → `502 AI_UNAVAILABLE`, contract `status='error'`, user can **Try again** without re-upload (PRD §11 recovery plan).
- Invalid JSON after repair → `422 AI_INVALID_OUTPUT`, same recovery.
- Chat failure → no assistant message stored; user message remains; UI offers Retry (re-sends the same question; server de-duplicates an identical trailing unanswered user message).
- Stage 7 swap point: `lib/ai/provider.ts` (only file that imports `openai`).

### 9.6 Hallucination guardrails summary (PRD §9)
Confidence on every term; ⚠️ + non-dismissible tooltip below 0.5; verbatim source sentence check; temperature 0.1 + JSON mode; document-only chat prompt; mandatory citations; "Based on the document…" prefix; automated not-found regression test; disclaimer on every results page; inline correction storing `original_value`.

---

## 10. API Specification

Conventions: JSON bodies unless noted; auth = Supabase session cookie; errors `{"error":{"code":"…","message":"…"}}`; ids are UUIDs (validated with `z.string().uuid()` → 404 `NOT_FOUND` if not owned). Common errors on all authed routes: `401 UNAUTHORIZED`, `429 RATE_LIMITED` (with `Retry-After`), `500 INTERNAL_ERROR`.

| # | Method & path | Purpose | Auth |
|---|---|---|---|
| 1 | `POST /api/auth/login` | Email/password sign-in | No |
| 2 | `POST /api/auth/logout` | Sign out | Yes |
| 3 | `GET /auth/callback` | Exchange auth code for session | No |
| 4 | `POST /api/contracts/upload` | Upload PDF + extract text | Yes |
| 5 | `GET /api/contracts` | List contracts | Yes |
| 6 | `GET /api/contracts/[id]` | Contract + key terms (+ signed URL) | Yes |
| 7 | `DELETE /api/contracts/[id]` | Delete contract and all data | Yes |
| 8 | `POST /api/contracts/[id]/process` | Run AI extraction | Yes |
| 9 | `PATCH /api/key-terms/[id]` | Edit a term value | Yes |
| 10 | `GET /api/contracts/[id]/chat` | Load chat history | Yes |
| 11 | `POST /api/contracts/[id]/chat` | Ask a question | Yes |
| 12 | `POST /api/feedback` | Submit/update feedback | Yes |
| 13 | `GET /api/contracts/[id]/export` | Download CSV | Yes |
| 14 | `GET /api/dashboard/stats` | Totals by type and status | Yes |
| 15 | `GET /api/health` | Uptime probe | No |

### 10.1 `POST /api/auth/login`
- Request: `{ email: z.string().email().max(254), password: z.string().min(8).max(72) }`
- 200: `{ user: { id, email } }` (cookies set)
- Errors: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `403 EMAIL_NOT_CONFIRMED`, `429 RATE_LIMITED`

### 10.2 `POST /api/auth/logout`
- Request: none → 200 `{ success: true }`; idempotent.

### 10.3 `GET /auth/callback?code=…&next=/dashboard`
- Exchanges code; `next` must be a relative path starting with `/` (open-redirect guard) → 302 `next`; on failure 302 `/login?error=auth_callback`.

### 10.4 `POST /api/contracts/upload` (multipart/form-data)
- Fields: `file` (PDF, ≤ 10 MB, MIME `application/pdf`, first bytes `%PDF-`), `contract_type` (`NDA`|`MSA`)
- 201: `{ contract: { id, name, contract_type, status: "uploaded", page_count, word_count, token_estimate, has_file: boolean } }`
- Errors: `400 VALIDATION_ERROR`, `400 INVALID_FILE`, `413 FILE_TOO_LARGE`, `422 TOO_MANY_PAGES`, `422 SCANNED_PDF` ("Scanned PDFs are not supported yet"), `422 CONTRACT_TOO_LONG`, `422 PDF_PARSE_FAILED`

### 10.5 `GET /api/contracts?sort=created_at|name|contract_type&order=asc|desc`
- 200: `{ contracts: [{ id, name, contract_type, status, page_count, created_at, processed_at }] }`
- Errors: `400 VALIDATION_ERROR`

### 10.6 `GET /api/contracts/[id]`
- 200: `{ contract: {…, detected_type, error_message}, key_terms: KeyTerm[], signed_url: string|null }`; updates `last_accessed_at`
- Errors: `404 NOT_FOUND`

### 10.7 `DELETE /api/contracts/[id]`
- 204 (storage object removed if present; DB cascade). Errors: `404 NOT_FOUND`

### 10.8 `POST /api/contracts/[id]/process`
- Request: `{ custom_terms: z.array(z.string().trim().min(2).max(60)).max(5).default([]) }` (case-insensitive unique)
- 200: `{ contract: { id, status: "completed", detected_type, processed_at }, key_terms: KeyTerm[] }`
- `KeyTerm = { id, term_name, value, original_value, page_number, confidence_score, source_sentence, is_custom, is_edited, edited_at }`
- Errors: `404 NOT_FOUND`, `409 ALREADY_PROCESSING`, `402 USAGE_LIMIT_REACHED`, `502 AI_UNAVAILABLE`, `422 AI_INVALID_OUTPUT`

### 10.9 `PATCH /api/key-terms/[id]`
- Request: `{ value: z.string().trim().min(1).max(2000) }`
- 200: `{ key_term: KeyTerm }` (`is_edited: true`, `original_value` preserved from first edit)
- Errors: `400 VALIDATION_ERROR`, `404 NOT_FOUND`

### 10.10 `GET /api/contracts/[id]/chat`
- 200: `{ session_id: string|null, messages: [{ id, role, content, cited_pages, created_at }] }` (ascending)

### 10.11 `POST /api/contracts/[id]/chat`
- Request: `{ message: z.string().trim().min(1).max(2000) }`
- 200: `{ user_message: Message, assistant_message: Message }`
- Errors: `404 NOT_FOUND`, `409 CONTRACT_NOT_READY` (status ≠ completed), `502 AI_UNAVAILABLE`

### 10.12 `POST /api/feedback`
- Request: `{ contract_id: uuid, rating: z.enum(["up","down"]), comment: z.string().trim().max(1000).optional() }`
- 200: `{ feedback: { id, rating, comment, updated_at } }` (upsert on `user_id, contract_id`)
- Errors: `400 VALIDATION_ERROR`, `404 NOT_FOUND`

### 10.13 `GET /api/contracts/[id]/export?format=csv`
- 200 `text/csv; charset=utf-8`, columns `Term,Value,Page,Confidence (%),Edited,Custom,Source sentence`; cells beginning `= + - @` prefixed with `'`
- Errors: `400 VALIDATION_ERROR` (format ≠ csv), `404 NOT_FOUND`, `409 CONTRACT_NOT_READY`

### 10.14 `GET /api/dashboard/stats`
- 200: `{ total: number, by_type: { NDA: number, MSA: number }, by_status: { uploaded, processing, completed, error } }`

### 10.15 `GET /api/health`
- 200: `{ status: "ok" }` (no DB/AI calls, excluded from middleware)

---

## 11. Feature Breakdown

### Phase 1 — MVP (P0 + P1; PRD v0.1–v1.0)
| Feature | Description | Acceptance criteria | Dependencies |
|---|---|---|---|
| F1 Auth & session | Signup (check-email state), login, logout, callback, protected routes | Auth ≤ 10 s; redirect to dashboard; clear invalid-credential error (US-001, FR-01) | Supabase project, schema |
| F2 Landing page | Static marketing page with "Sign In" / "Get Started Free" | Renders without auth; links work | F1 |
| F3 Dashboard & history | Stats cards, sortable/filterable list, empty state | Shows name, type, date, status; row opens results (US-008, FR-10) | F1, F4 |
| F4 Upload & text extraction | Type select, dropzone, server extraction, storage | ≤ 10 MB / 20 pages; scanned rejected; text stored with markers (US-002, FR-02, FR-03) | F1 |
| F5 Term preview & custom terms | Preview list by type; ≤ 5 custom terms | Custom terms shown with badge and returned in results (US-005, FR-05) | F4 |
| F6 AI extraction pipeline | Process route, status machine, retry | ≤ 30 s P95; ≥ 80% of standard terms with values; Try again on error (US-002) | F4, F5 |
| F7 Key-terms panel | Name, value, page, confidence, ⚠️, "Why?" | Confidence colour bands; < 50% warning + tooltip (US-003, US-004, FR-04, FR-11) | F6 |
| F8 Document viewer | PDF viewer, text fallback, click-to-page + highlight | All pages, zoom, scroll; responds to `targetPage` (US-006, FR-06, FR-07) | F4, F7 |
| F9 Inline editing | Edit value, Edited badge, original preserved | Save ≤ 2 s (US-009) | F7 |
| F10 Contract chat | Grounded Q&A, citations, persistent history | ≤ 15 s; page citation; history reloads (US-007, US-012, FR-08, FR-09) | F6, F8 |
| F13 Delete & retention | Delete contract + data; 90-day PDF cleanup | Cascade verified; storage removed | F4 |
| F14 Rate limiting & usage | Per-action limits, plan quotas | 429 with Retry-After; 402 on quota | Schema |
| Platform | RLS, storage policies, single SQL file, disclaimer, error states | Cross-user access denied (FR-13, FR-14) | — |

### Phase 2 — P2 / v1.1
| Feature | Description | Acceptance criteria | Dependencies |
|---|---|---|---|
| F11 Feedback | 👍/👎 + comment per contract | Saved to `user_feedback` (US-010, FR-12) | F7 |
| F12 Export CSV | Download key terms | File ≤ 5 s (US-011) | F7 |
| Export PDF summary | Printable summary report | ≤ 5 s | F12 |
| Batch upload | Up to 5 PDFs queued | Each processed independently | F4, F6 |
| Dashboard analytics | Contracts by month, correction rate | Charts from DB aggregates | F3, F9 |

### Phase 3 — v1.2
| Feature | Description | Acceptance criteria | Dependencies |
|---|---|---|---|
| OCR | Scanned PDF support | Scanned PDFs extract ≥ 90% text fidelity | F4 |
| Comparison | Side-by-side terms for 2 contracts | Same term names aligned | F7 |
| Email notifications | Processing-complete email | Sent ≤ 1 min after completion | F6 |
| Team workspaces | Shared contracts, ≤ 5 seats | Org-scoped RLS | F1, schema change |

---

## 12. Folder Structure

```
netlify.toml                         # repo root: base=contractiq (Stage 6)
contractiq/
├── app/
│   ├── layout.tsx                   # root layout: Inter font, globals.css, Toaster
│   ├── page.tsx                     # F2 landing page
│   ├── globals.css                  # Tailwind layers + CSS variables from design.md
│   ├── not-found.tsx                # global 404
│   ├── (auth)/
│   │   ├── layout.tsx               # centered auth card layout
│   │   ├── login/page.tsx           # F1 LoginForm
│   │   └── signup/page.tsx          # F1 SignupForm + CheckEmailState
│   ├── auth/callback/route.ts       # F1 exchange code for session
│   ├── (dashboard)/
│   │   ├── layout.tsx               # AppShell (TopNav, UserMenu)
│   │   ├── dashboard/
│   │   │   ├── page.tsx             # F3 stats + contracts table
│   │   │   ├── loading.tsx          # skeleton
│   │   │   └── error.tsx            # error boundary
│   │   └── contracts/
│   │       ├── new/page.tsx         # F4/F5/F6 NewContractWizard
│   │       └── [id]/
│   │           ├── page.tsx         # F7/F8/F10 ResultsView
│   │           ├── loading.tsx
│   │           ├── error.tsx
│   │           └── not-found.tsx
│   └── api/
│       ├── auth/login/route.ts      # F1
│       ├── auth/logout/route.ts     # F1
│       ├── health/route.ts          # uptime probe
│       ├── dashboard/stats/route.ts # F3
│       ├── contracts/route.ts       # F3 GET list
│       ├── contracts/upload/route.ts            # F4
│       ├── contracts/[id]/route.ts              # F8 GET, F13 DELETE
│       ├── contracts/[id]/process/route.ts      # F6
│       ├── contracts/[id]/chat/route.ts         # F10 GET/POST
│       ├── contracts/[id]/export/route.ts       # F12
│       ├── key-terms/[id]/route.ts              # F9 PATCH
│       └── feedback/route.ts                    # F11
├── components/
│   ├── ui/                          # Button, Input, Textarea, Select, Badge, Card, Tabs, Dialog,
│   │                                # Tooltip, Toast, Spinner, Skeleton, EmptyState, ErrorState
│   ├── shared/                      # AppShell, TopNav, UserMenu, DisclaimerBanner, Logo
│   ├── landing/                     # Hero, ValueProps, HowItWorks, Footer
│   ├── auth/                        # LoginForm, SignupForm, CheckEmailState
│   ├── dashboard/                   # StatsCards, ContractsTable, DeleteContractDialog
│   ├── contracts/                   # NewContractWizard, ContractTypeSelect, UploadDropzone,
│   │                                # TermPreviewCard, CustomTermInput, ProcessingProgress, ProcessError
│   ├── results/                     # ResultsView, ResultsHeader, KeyTermsPanel, KeyTermRow,
│   │                                # ConfidenceBadge, PageChip, WhyDisclosure, InlineEditor,
│   │                                # TypeMismatchBanner, FeedbackControl, ExportButton
│   ├── viewer/                      # PdfViewer (react-pdf), TextViewer, DocumentPane
│   └── chat/                        # ChatPanel, MessageList, ChatMessage, CitationChip, ChatComposer
├── hooks/                           # useChat, useKeyTerms, useProcessContract, useUpload
├── lib/
│   ├── supabase/                    # client.ts, server.ts, admin.ts, middleware.ts (updateSession)
│   ├── ai/                          # provider.ts, extract.ts, chat.ts, classify-query.ts,
│   │   └── prompts/                 # term-library.ts, extraction.ts, chat.ts, few-shot.ts
│   ├── pdf/                         # extract-text.ts (pdf-parse, [PAGE N]), page-markers.ts
│   ├── services/                    # contracts.ts, key-terms.ts, chat.ts, feedback.ts, export.ts
│   ├── security/                    # auth-guard.ts, rate-limiter.ts, usage.ts, sanitize.ts,
│   │                                # prompt-guard.ts, upload-validator.ts (filled by Stage 5)
│   ├── validation/                  # auth.ts, contracts.ts, key-terms.ts, chat.ts, feedback.ts (Zod)
│   └── utils/                       # api-error.ts, handle-route.ts, csv.ts, format.ts, cn.ts
├── types/                           # database.ts (generated), api.ts, domain.ts
├── styles/                          # tokens.css (optional split of design tokens)
├── public/                          # logo.svg, og-image.png, pdf.worker.min.mjs
├── supabase/                        # rls-policies.sql (Stage 5); schema lives in docs/specs/
├── tests/                           # unit/, api/, e2e/ (only if tests requested)
├── middleware.ts                    # updateSession + route guard
├── .env.local.example
├── .gitignore
├── next.config.mjs                  # serverComponentsExternalPackages: ['pdf-parse']
├── tailwind.config.ts               # design.md tokens
├── postcss.config.mjs
├── tsconfig.json                    # strict, paths @/* → ./*
└── package.json
```

---

## 13. Naming Conventions

| Item | Convention | Example |
|---|---|---|
| Folders | kebab-case | `key-terms/`, `rate-limiter.ts` |
| Route segments | kebab-case, dynamic `[id]` | `app/api/contracts/[id]/process/route.ts` |
| Components (files and exports) | PascalCase `.tsx` | `KeyTermRow.tsx` → `export function KeyTermRow` |
| Hooks | camelCase prefixed `use` | `useChat.ts` |
| Lib / services | kebab-case files, camelCase functions | `lib/ai/extract.ts` → `extractKeyTerms()` |
| Zod schemas | camelCase + `Schema` | `processContractSchema` |
| Types | PascalCase | `KeyTerm`, `ContractStatus` |
| API paths | plural nouns, kebab-case | `/api/key-terms/[id]` |
| Error codes | UPPER_SNAKE | `SCANNED_PDF`, `RATE_LIMITED` |
| DB tables / columns | snake_case plural tables | `chat_messages.cited_pages` |
| DB functions / triggers | snake_case verbs | `handle_new_user`, `set_updated_at` |
| Env vars | Canonical names from `CLAUDE.md` only | `OPENAI_API_KEY`, `MAX_CHAT_HISTORY` |
| Config files | Framework defaults | `next.config.mjs`, `tailwind.config.ts` |
| Tailwind tokens | semantic | `bg-brand`, `text-ink-muted`, `bg-danger-subtle` |
| Prompt versions | `area-vMAJOR.MINOR` | `extract-v1.0`, `chat-v1.0` |

---

## 14. Testing Strategy

Tests are written only when requested (CLAUDE.md Stage 4), but the strategy below is the reference.

| Level | Framework | Scope | Target |
|---|---|---|---|
| Unit | Vitest | `lib/pdf` page markers & limits, `lib/ai` output validation/post-processing, `classify-query`, CSV escaping, Zod schemas, confidence banding | ≥ 80% lines in `lib/` |
| API / integration | Vitest + mocked Supabase and OpenAI (`vi.mock`) | Every route: auth, validation, error envelope, rate limit, status transitions | Every route + every error code |
| E2E | Playwright | Signup → upload fixture NDA → process → edit → chat → export → delete; cross-user access returns 404 | Critical path green on CI |
| AI eval (offline) | Node script `scripts/eval-extraction.ts` | F1/precision/recall vs 30 NDA + 20 MSA labelled set; page accuracy; calibration buckets | F1 ≥ 88% NDA / 85% MSA; page ≥ 92%; calibration ≤ 0.10 |
| Hallucination regression | Vitest (live, opt-in flag) | Ask an out-of-document question → expect "I cannot find this in the document." | 100% pass |
| Security | Manual + scripted | RLS cross-user tests, storage path tests, prompt-injection fixtures | 0 critical findings |
| Performance | Timing logs | Upload→results P95 on 20-page fixture | ≤ 30 s |

Definition of Done for build stages remains: `npm install`, `npx tsc --noEmit`, `npm run lint`, `npm run build` all pass.

---

## 15. Specs to Implementation Mapping

Spec files are produced in Stage 2 under `docs/specs/`. Flow for each: **PRD requirement → spec → schema/API → lib → route → components → tests**.

| Spec (Stage 2) | PRD IDs | Implementation files |
|---|---|---|
| `01-auth.md` | US-001, FR-01 | `middleware.ts`, `lib/supabase/*`, `app/api/auth/{login,logout}/route.ts`, `app/auth/callback/route.ts`, `app/(auth)/*`, `components/auth/*`, `lib/validation/auth.ts` |
| `02-landing.md` | Flow 1 | `app/page.tsx`, `components/landing/*` |
| `03-dashboard.md` | US-008, FR-10 | `app/(dashboard)/dashboard/*`, `app/api/contracts/route.ts`, `app/api/dashboard/stats/route.ts`, `components/dashboard/*`, `lib/services/contracts.ts` |
| `04-upload-extraction.md` | US-002, FR-02, FR-03 | `app/api/contracts/upload/route.ts`, `lib/pdf/*`, `lib/security/upload-validator.ts`, `components/contracts/{UploadDropzone,ContractTypeSelect}.tsx` |
| `05-term-preview-custom.md` | US-005, FR-05 | `components/contracts/{TermPreviewCard,CustomTermInput}.tsx`, `lib/ai/prompts/term-library.ts`, `custom_key_terms` |
| `06-ai-extraction.md` | US-002–US-004, FR-04, FR-11 | `app/api/contracts/[id]/process/route.ts`, `lib/ai/{provider,extract}.ts`, `lib/ai/prompts/*`, `hooks/useProcessContract.ts`, `components/contracts/ProcessingProgress.tsx` |
| `07-key-terms-panel.md` | US-003, US-004, FR-04, FR-11 | `components/results/{KeyTermsPanel,KeyTermRow,ConfidenceBadge,PageChip,WhyDisclosure}.tsx` |
| `08-document-viewer.md` | US-006, FR-06, FR-07 | `components/viewer/*`, `app/api/contracts/[id]/route.ts` (signed URL) |
| `09-inline-editing.md` | US-009 | `app/api/key-terms/[id]/route.ts`, `components/results/InlineEditor.tsx`, `hooks/useKeyTerms.ts` |
| `10-contract-chat.md` | US-007, US-012, FR-08, FR-09 | `app/api/contracts/[id]/chat/route.ts`, `lib/ai/{chat,classify-query}.ts`, `lib/services/chat.ts`, `components/chat/*`, `hooks/useChat.ts` |
| `11-feedback.md` | US-010, FR-12 | `app/api/feedback/route.ts`, `components/results/FeedbackControl.tsx` |
| `12-export.md` | US-011 | `app/api/contracts/[id]/export/route.ts`, `lib/utils/csv.ts`, `components/results/ExportButton.tsx` |
| `13-delete-retention.md` | PRD §5 retention | `app/api/contracts/[id]/route.ts` (DELETE), `components/dashboard/DeleteContractDialog.tsx`, pg_cron job in schema |
| `14-rate-limiting-usage.md` | PRD v1.0, §5 cost | `lib/security/{rate-limiter,usage}.ts`, `rate_limit_events` |
| `supabase-schema.sql` | FR-13, FR-14 | All tables §8, RLS, triggers, bucket + storage policies |
| `.env.local.example` | — | `contractiq/.env.local.example` with canonical variable names |
