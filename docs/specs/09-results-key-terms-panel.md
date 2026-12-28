# 09: Results Page & Key Terms Panel

**Purpose:** The contract results workspace: document pane on the left (spec 10) and a tabbed side panel on the right (Key Terms | Chat). It shows each term with value, page reference, confidence, low-confidence warning and verbatim source sentence, plus the disclaimer and type-mismatch banners.
**Depends on:** 08
**PRD refs:** US-003, US-004, FR-04, FR-07, FR-11, §9 (⚠️ below 50%, non-dismissible tooltip, "Why?", disclaimer). HLD §5.5; LLD F7.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/(dashboard)/contracts/[id]/page.tsx` | server |
| `app/(dashboard)/contracts/[id]/loading.tsx` | server |
| `app/(dashboard)/contracts/[id]/error.tsx` | client |
| `app/(dashboard)/contracts/[id]/not-found.tsx` | server |
| `app/api/contracts/[id]/route.ts` | route `GET` (this spec) and `DELETE` (spec 13) |
| `lib/services/contracts.ts` | add `getContractDetail`, `touchLastAccessed` |
| `lib/services/storage.ts` | server: `createSignedPdfUrl(supabase, filePath)` |
| `components/results/ResultsView.tsx` | client: layout and shared state |
| `components/results/ResultsHeader.tsx` | client |
| `components/results/TypeMismatchBanner.tsx` | server-compatible |
| `components/results/KeyTermsPanel.tsx` | client |
| `components/results/KeyTermRow.tsx` | client |
| `components/results/ConfidenceBadge.tsx` | server-compatible |
| `components/results/PageChip.tsx` | client |
| `components/results/WhyDisclosure.tsx` | client |
| `components/results/LowConfidenceWarning.tsx` | client |
| `components/results/ProcessingState.tsx` | client (polling) |
| `components/results/ReRunDialog.tsx` | client |
| `hooks/useKeyTerms.ts` | client (state; edits are added in spec 11) |

## 2. Data loading

**`GET /api/contracts/[id]`**:
1. `requireAuth`, then `parseId`.
2. `getContractDetail(supabase, user.id, id)`. Columns: `id,name,original_filename,contract_type,detected_type,status,error_message,page_count,word_count,file_size_bytes,file_path,created_at,processed_at,updated_at`. The contract text is **not** included.
3. `listKeyTerms(supabase, id)`, ordered by `sort_order`.
4. `signed_url = file_path ? await createSignedPdfUrl(supabase, file_path) : null`. Signing uses the user's client, expires in 3600 s, and returns null on error.
5. `touchLastAccessed(supabase, id)` sets `last_accessed_at=now()`. It is fire-and-forget, and its errors are logged.
6. **200** `{ contract: ContractDetail, key_terms: KeyTerm[], signed_url: string | null }`, where `has_file = !!file_path`.

**Page** (`page.tsx`, server):
- Calls the same services directly, not via HTTP, plus `contract_text` for the text fallback, the chat history (spec 12) and existing feedback (spec 14).
- Not found: `notFound()`.
- `status === 'uploaded'`: `redirect('/contracts/new?resume={id}')`.
- Props passed to `ResultsView`: `{ contract, keyTerms, signedUrl, contractText, initialMessages, initialFeedback }`.

## 3. Layout (`ResultsView`)

```
┌──────────────────────────────── ResultsHeader ────────────────────────────────┐
│ ← Contracts · {name} [NDA] [Completed]       👍👎  Export CSV  Re-run  Delete │
├──────────────── DisclaimerBanner · TypeMismatchBanner? ───────────────────────┤
│ DocumentPane (spec 10)                │ Tabs: Key Terms | Chat               │
│ 60% at ≥1024px                        │ 40%, min 380px, max 520px            │
└───────────────────────────────────────┴──────────────────────────────────────┘
```

- **Container:** `flex h-[calc(100dvh-3.5rem)] flex-col` (the 56px top nav sits above). The body is `grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_clamp(380px,40vw,520px)]`. The panes scroll independently, with `border-l border-line` between them.
- **768–1023px:** a segmented control "Document | Key Terms | Chat" (`Tabs`) shows one pane at a time.
- **Below 768px:** the same control, full-width; header actions collapse into a `MoreHorizontal` menu.
- **State:**
  ```ts
  { activeTab: 'terms' | 'chat'; mobilePane: 'document' | 'terms' | 'chat';
    target: { page: number; highlight: string | null; nonce: number } | null }
  ```
  `navigateTo(page, highlight)` sets `target` with `nonce = Date.now()`, so repeat clicks re-trigger. Below 1024px it also switches `mobilePane` to `'document'`.

**`ResultsHeader`** (`border-b border-line bg-surface-card px-4 py-3`):
- Breadcrumb link "Contracts" to `/dashboard`, then the name (`text-body-lg`, truncate), a type `Badge` neutral and a `StatusBadge`.
- Actions:
  - `FeedbackControl` (14) and `ExportButton` (15). Both are shown only when `status==='completed'`.
  - "Re-run analysis" (ghost, `RefreshCw`) opens `ReRunDialog`: "Re-running replaces all extracted terms, including your edits. Continue?" Confirm calls `run([])` from `useProcessContract` and shows `ProcessingState`.
  - "Delete" (ghost danger, `Trash2`) opens the spec 13 dialog.

**Banners** (`px-4 pt-3 flex flex-col gap-2`):
- `DisclaimerBanner` always shows (spec 05).
- `TypeMismatchBanner` shows when `detected_type && detected_type !== 'OTHER' && detected_type !== contract_type`: `Alert` tone warning "This looks like an {detected}, but you selected {selected}. Some terms may be missing." When `detected_type === 'OTHER'`, it reads "This may not be an NDA or MSA. Results may be incomplete."

## 4. Key Terms panel

**`KeyTermsPanel`**, props `{ terms: KeyTerm[]; onNavigate(page: number, highlight: string | null): void; onUpdate(t: KeyTerm): void }`:
- The summary line (`text-body-sm text-content-secondary`, sticky top) reads "{n} terms · {k} need review", where k counts terms with confidence < 0.5.
- If `k / n > 0.5`, an extra `Alert` warning reads "Most terms are low confidence — this may not be a standard {type}. Verify carefully."
- Groups: standard terms, then the heading "Custom terms" (`text-body-sm font-medium text-content-secondary`, no uppercase) for `is_custom`.

**`KeyTermRow`** (`border-b border-line px-4 py-3 flex flex-col gap-2`):

| Line | Content |
|---|---|
| 1 | `term_name` (`text-body-lg`), then badges: "Custom" (accent) if `is_custom`, "Edited" (brand) if `is_edited` (spec 11), `LowConfidenceWarning` if confidence < 0.5, and on the right `ConfidenceBadge` |
| 2 | Value: `text-body-lg text-content-primary`, clamped to 4 lines with "Show more". When null: *"Not found in document"* in `text-content-secondary italic`. Clicking the value starts the inline edit (spec 11) |
| 3 | `PageChip` and `WhyDisclosure` toggle |

- **`ConfidenceBadge({ score })`:** `Badge` with tone success (≥ 0.8), warning (0.5–0.79) or danger (< 0.5). The text is `${confidencePercent(score)}%` and `aria-label="Confidence {p} percent, {high|medium|low}"`. Colour is never the only signal.
- **`LowConfidenceWarning`:** an `AlertTriangle` icon (`text-danger`, 16px) wrapped in a persistent `Tooltip`: "Low confidence — we recommend verifying this in the document directly." It is focusable (`tabIndex=0`, `aria-label` = the same text) and has no close button.
- **`PageChip({ page, onClick })`:** a `Button` ghost sm labelled "p. {page}" with a `FileSearch` icon and `aria-label="Go to page {page}"`. Clicking calls `onNavigate(page, source_sentence)`. When `page === null` it renders a static "—".
- **`WhyDisclosure({ sentence })`:** a `button aria-expanded` labelled "Why?" with a chevron. Expanded, it shows the sentence in a `blockquote` styled `border-l-2 border-brand bg-surface-subtle p-3 text-body-sm text-content-secondary`, rendered as text (never HTML). When `sentence === null` it shows "No supporting sentence was found in the document."
- **Low-confidence focus:** when a row with confidence < 0.5 receives focus or "Why?" opens, it calls `onNavigate(page, sentence)` once (if `page` is set), so the viewer shows the area to verify (PRD §9).

**Status-dependent rendering of the side panel:**

| `status` | Panel |
|---|---|
| `completed` | Key-terms list |
| `processing` (not stale) | `ProcessingState`: steps UI from spec 08, polling `GET /api/contracts/[id]` every 3 s for up to 2 minutes, then `router.refresh()` |
| `error`, or `processing` stale for 5+ minutes | `ProcessError` with Try again (spec 08 `run([])`) |

The Chat tab is disabled (with a tooltip "Available after analysis completes") unless `status==='completed'`.

## 5. Loading, empty, error

- **`loading.tsx`:** a header skeleton, a left pane `Skeleton` full height and 8 right-pane row skeletons.
- **Empty:** `completed` with 0 terms cannot happen (spec 08 guarantees all requested terms exist). If it does, show `EmptyState` "No terms extracted" with a Re-run button.
- **`error.tsx`:** `ErrorState` "Couldn't load this contract" with Retry (`reset()`) and a link back to the dashboard.
- **`not-found.tsx`:** "Contract not found. It may have been deleted." with a link to `/dashboard`. Another user's id lands here (404, not 403).

## 6. Edge cases

- **Value over 2,000 characters** cannot happen (DB check). Long values are clamped, with "Show more".
- **Expired signed URL** is handled in spec 10.
- **Contract deleted in another tab** makes the next API call return 404, which shows a toast and redirects to the dashboard.
- **Many custom terms** (5) all render under "Custom terms".

## 7. Acceptance criteria

- [ ] Each term shows name, value (or "Not found in document"), page chip, confidence % with the correct colour band (PRD §9: green ≥ 80, amber 50–79, red < 50).
- [ ] Terms below 50% show ⚠️ with the exact non-dismissible tooltip text.
- [ ] "Why?" reveals the verbatim source sentence.
- [ ] A page chip click scrolls the viewer to that page (verified with spec 10).
- [ ] The disclaimer is visible on every results page.
- [ ] The type-mismatch banner appears when `detected_type` differs from the selection.
- [ ] Another user's contract URL renders the not-found page.
