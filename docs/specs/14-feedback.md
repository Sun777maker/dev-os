# 14: Feedback (Thumbs Up / Down)

**Purpose:** Let users rate a contract review and optionally comment. The feedback powers the quality signals in PRD §10–§11.
**Depends on:** 09
**PRD refs:** US-010, FR-12 (P2 / v1.1). LLD F11.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/api/feedback/route.ts` | route `POST` |
| `lib/services/feedback.ts` | server: `upsertFeedback`, `getFeedback` |
| `components/results/FeedbackControl.tsx` | client |

## 2. API: `POST /api/feedback`

| Step | Action |
|---|---|
| 1 | `requireAuth()` → `enforceRateLimit(user.id, 'feedback')` (20 per 10 min, fails open) |
| 2 | `{ contract_id, rating, comment } = parseJson(req, feedbackSchema)` |
| 3 | `verifyContractOwnership(supabase, user.id, contract_id, 'id,status')`; `status !== 'completed'` returns `409 CONTRACT_NOT_READY` |
| 4 | `upsert({ user_id, contract_id, rating, comment: comment ?? null }, { onConflict: 'user_id,contract_id' }).select('id,rating,comment,updated_at').single()` |
| 5 | **200** `{ feedback: Feedback }` |

Errors: `401`, `404`, `409`, `422`, `429`, `500`.

`getFeedback(supabase, userId, contractId)` is used by the results page server component for `initialFeedback`.

## 3. UI: `FeedbackControl`

Props: `{ contractId: string; initial: Feedback | null }`

- Two toggle buttons (ghost sm, `aria-pressed`):
  - `ThumbsUp` "Helpful", active style `bg-success-subtle text-success-text`
  - `ThumbsDown` "Not helpful", active style `bg-danger-subtle text-danger`
- A click POSTs the rating immediately (optimistic), then opens a popover anchored to the button (`rounded-modal bg-surface-card shadow-md border border-line p-4 w-80`):
  - The label "Anything to add? (optional)" and a `Textarea` with a 1,000-character limit and counter.
  - Buttons: "Send" (primary sm) re-POSTs with the comment; "Skip" closes the popover.
- On success, the toast "Thanks for your feedback". On error, roll back the rating and toast `friendlyMessage(code)`.
- Requests are serialised; the last click wins.
- Hidden unless the contract `status === 'completed'`.
- Below `md`, it renders inside the header overflow menu as two menu items.

## 4. Edge cases

- **Whitespace-only comment** is stored as null (the Zod transform).
- **Switching rating** updates the same row (unique `user_id, contract_id`).
- **Comment over 1,000 characters** is blocked client-side; the server returns `422`.

## 5. Acceptance criteria

- [ ] 👍 or 👎 saves to `user_feedback`; reload shows the selected state (US-010).
- [ ] An optional comment is saved and updated on re-send.
- [ ] One row per user per contract, at most.
