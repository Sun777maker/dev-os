# 05: App Shell & Dashboard

**Purpose:** The authenticated application shell (top bar, user menu) and the dashboard: contract totals, NDA/MSA breakdown and a sortable, filterable contract list.
**Depends on:** 01–04
**PRD refs:** US-008, FR-10, Flow 2. HLD §5.3; LLD F3.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/(dashboard)/layout.tsx` | server: `AppShell` |
| `app/(dashboard)/dashboard/page.tsx` | server, **replaces** the placeholder |
| `app/(dashboard)/dashboard/loading.tsx` | server |
| `app/(dashboard)/dashboard/error.tsx` | client (`'use client'`, `{ error, reset }`) |
| `app/api/contracts/route.ts` | route `GET` (list) |
| `app/api/dashboard/stats/route.ts` | route `GET` |
| `lib/services/contracts.ts` | server: `listContracts`, `getDashboardStats` (also used by 06, 09, 13) |
| `components/shared/AppShell.tsx` | server |
| `components/shared/TopNav.tsx` | server |
| `components/shared/UserMenu.tsx` | client |
| `components/shared/Logo.tsx` | server (inline SVG mark plus the "ContractIQ" wordmark) |
| `components/shared/DisclaimerBanner.tsx` | server (also used by 09) |
| `components/dashboard/StatsCards.tsx` | server |
| `components/dashboard/ContractsTable.tsx` | client |
| `components/dashboard/StatusBadge.tsx` | server-compatible (no hooks) |
| `components/dashboard/ContractRowMenu.tsx` | client (Open / Delete; Delete opens `DeleteContractDialog` from spec 13) |

## 2. Shell

**`app/(dashboard)/layout.tsx`**:
- Calls `getCurrentUser()`. If there is no user, `redirect('/login')`; the middleware normally catches this first.
- Renders `<AppShell email={user.email ?? ''}>{children}</AppShell>`.

**`AppShell`**:
- Layout: `<div className="flex min-h-dvh flex-col bg-surface-page">`, then `<TopNav/>`, then `<main id="main" className="flex-1 min-h-0">`.
- A skip link "Skip to content" points at `#main`.

**`TopNav`** (`h-14` = 56px, `border-b border-line bg-surface-card px-4 md:px-6`, flex justify-between):

| Left | Right |
|---|---|
| `Logo` linking to `/dashboard` | `Button` primary sm, icon `Plus`, label "Review a Contract" linking to `/contracts/new` (icon only below `sm`, with `aria-label`); then `UserMenu` |

**`UserMenu`** (client):
- Avatar button (initials from the email, `rounded-full bg-brand-subtle text-brand h-8 w-8`, `aria-haspopup="menu"`).
- The dropdown (`rounded-card shadow-md bg-surface-card border border-line`) shows the email in `text-body-sm text-content-secondary` and a "Sign out" menu item.
- Sign out calls `apiFetch('/api/auth/logout', { method: 'POST' })`, then `router.replace('/login')` and `router.refresh()`.
- Esc and outside-click close the menu.

**`DisclaimerBanner`**: an `Alert` tone neutral with a `Scale` icon and the text "This is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer."

## 3. Service functions (`lib/services/contracts.ts`)

```ts
export const CONTRACT_LIST_COLUMNS = 'id,name,contract_type,status,page_count,created_at,updated_at,processed_at';
export async function listContracts(supabase, userId, opts: { sort: 'created_at'|'name'|'contract_type'; order: 'asc'|'desc' }): Promise<ContractListItem[]>
// .from('contracts').select(CONTRACT_LIST_COLUMNS).eq('user_id', userId).order(opts.sort, { ascending: opts.order === 'asc' }).limit(500)
export async function getDashboardStats(supabase, userId): Promise<DashboardStats>
// .from('contracts').select('contract_type,status').eq('user_id', userId).limit(5000) → reduce in JS:
// total = rows.length; by_type {NDA,MSA}; by_status {uploaded,processing,completed,error} (all keys present, default 0)
export function effectiveStatus(c: { status: ContractStatus; updated_at?: string }): ContractStatus
// 'processing' with updated_at older than 5 minutes → 'error' (stale; see spec 08)
```

`CONTRACT_LIST_COLUMNS` includes `updated_at` so the UI can compute `effectiveStatus`.

## 4. API routes

| Route | Steps | 200 response |
|---|---|---|
| `GET /api/contracts?sort=&order=` | `requireAuth` → `parseQuery(listContractsQuerySchema)` → `listContracts` | `{ contracts: ContractListItem[] }` |
| `GET /api/dashboard/stats` | `requireAuth` → `getDashboardStats` | `DashboardStats` |

Errors: `401`, `422 VALIDATION_ERROR` (bad sort/order), `500`. No rate limit (read-only, cheap).

## 5. Dashboard page

`app/(dashboard)/dashboard/page.tsx` (server): `requireAuth` is not used in pages. It calls `getCurrentUser()`, `createClient()`, then `Promise.all([getDashboardStats, listContracts({sort:'created_at',order:'desc'})])`.

Layout (`mx-auto w-full max-w-6xl px-4 py-8 md:px-8 flex flex-col gap-10`):
1. Header row: `<h1 className="text-h5">Contracts</h1>` and the caption "Review NDAs and MSAs with page-level references." in `text-body-sm text-content-secondary`.
2. `StatsCards` in a 3-column grid (1 column below `sm`). Each card is a `Card p-6` with label `text-body-sm text-content-secondary` and value `text-h4 tabular-nums`; the cards are "Total reviewed", "NDAs" and "MSAs".
3. `ContractsTable`, or `EmptyState` when `total === 0`.

**`ContractsTable`** (client), props `{ contracts: ContractListItem[] }`:

| Aspect | Spec |
|---|---|
| Toolbar | Search `Input` (`aria-label="Search contracts"`, placeholder "Search by name", lucide `Search` icon) and a result count `text-body-sm text-content-secondary` |
| Columns | Name (truncate, `title`=full name) · Type (`Badge` neutral) · Uploaded (`formatRelative`, `title`=`formatDate`) · Status (`StatusBadge` of `effectiveStatus`) · actions (`ContractRowMenu`) |
| Sorting | Header buttons for Name, Type and Uploaded; `aria-sort`; local state `{ sortKey, sortDir }`; default Uploaded desc; `useMemo` filter (case-insensitive `includes`) then sort (`localeCompare` for strings) |
| Row click / Enter | `uploaded` goes to `/contracts/new?resume={id}`; everything else goes to `/contracts/{id}`. Rows are `<tr tabIndex={0}>` with `onKeyDown` Enter |
| Styles | Wrapper `Card overflow-hidden`; `thead` `bg-surface-subtle text-body-sm text-content-secondary`; rows `border-t border-line hover:bg-surface-subtle cursor-pointer` |
| Mobile (< 768px) | Renders a stacked list of cards (name, badges, date) instead of the table |
| No search match | "No contracts match '{query}'." with a Clear button |

**`StatusBadge`** tone and label:

| Status | Tone and label |
|---|---|
| uploaded | neutral "Uploaded — not analysed" |
| processing | brand + `Spinner` "Analysing" |
| completed | success "Completed" |
| error | danger "Error — retry" |

**Empty state:** `EmptyState` with icon `FileText`, title "No contracts reviewed yet", description "Upload your first contract to begin." and action `Button` "Review a Contract" linking to `/contracts/new`.

**`loading.tsx`:** three `Skeleton h-28 rounded-card` stat placeholders and six `Skeleton h-12` table-row placeholders.

**`error.tsx`:** `ErrorState` "Couldn't load your contracts" with a Retry button that calls `reset()`.

## 6. Edge cases

| Case | Behaviour |
|---|---|
| Zero contracts | Stats show 0; table replaced by the empty state |
| 200-character name | Truncated with an ellipsis; full name in the tooltip |
| Stuck `processing` > 5 min | Shown as "Error — retry"; opening it shows the retry UI (09) |
| More than 500 contracts | First 500 by sort order; acceptable for MVP (PRD: 5–15 per month) |
| Session expired while on the page | Next navigation is redirected by the middleware |

## 7. Acceptance criteria

- [ ] The dashboard shows the correct total, NDA and MSA counts for the signed-in user only.
- [ ] Each row shows name, type, upload date and status (US-008); sorting by each column works both ways.
- [ ] The search filters rows as you type; the empty and no-match states render.
- [ ] "Review a Contract" opens `/contracts/new`; Sign out returns to `/login`.
- [ ] Usable at 390px with no horizontal page scroll.
