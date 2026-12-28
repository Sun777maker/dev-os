# 11: Inline Term Editing

**Purpose:** Let the user correct an extracted value in place. The original AI value is preserved and the term is marked "Edited".
**Depends on:** 09
**PRD refs:** US-009 (edit, saved in ≤ 2 s, original preserved), §9 "User correction loop", §10 correction rate ≤ 12%. LLD F9.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/api/key-terms/[id]/route.ts` | route `PATCH` |
| `lib/services/key-terms.ts` | add `updateKeyTermValue` |
| `components/results/InlineEditor.tsx` | client |
| `components/results/EditedBadge.tsx` | client |
| `hooks/useKeyTerms.ts` | extend: `updateValue` |

## 2. API: `PATCH /api/key-terms/[id]`

| Step | Action |
|---|---|
| 1 | `requireAuth()`; `id = parseId(params.id)` |
| 2 | `enforceRateLimit(user.id, 'edit')` (60 per 10 min; fails open) |
| 3 | `{ value } = await parseJson(req, updateKeyTermSchema)` |
| 4 | `current = select id, value, original_value, is_edited from key_terms where id=:id and user_id=:uid` (`maybeSingle`); none means `404 NOT_FOUND` |
| 5 | If `value === current.value`, return 200 with the unchanged term (no write) |
| 6 | `update key_terms set value=:value, original_value = current.is_edited ? current.original_value : current.value, is_edited=true, edited_at=now() where id=:id and user_id=:uid` and `.select(KEY_TERM_COLUMNS).single()` |
| 7 | **200** `{ key_term: KeyTerm }` |

Errors: `401`, `404`, `422 VALIDATION_ERROR` (empty or over 2,000 characters), `429`, `500`.

`original_value` is set only on the **first** edit; later edits keep it. For a term the AI did not find (`value` null), `original_value` stays null and `is_edited` becomes true.

## 3. Client

**`useKeyTerms(initial: KeyTerm[])`** returns `{ terms, pendingIds, updateValue(id, value): Promise<boolean> }`:
1. Optimistically replace the term with `{ value, is_edited: true }` and add `id` to `pendingIds`.
2. Call `apiFetch(`/api/key-terms/${id}`, { method: 'PATCH', body: JSON.stringify({ value }) })`.
3. On success, replace the term with the server `key_term`. On error, roll back to the previous term and show the toast `friendlyMessage(code, "Couldn't save your edit. Try again.")`. Return `false`.
4. Finally, remove `id` from `pendingIds`.

**`InlineEditor`**, props `{ initialValue: string; saving: boolean; onSave(value: string): void; onCancel(): void }`:
- An auto-focused `Textarea` with `autoGrow` (`maxRows` 8), `rounded-input border-brand ring-2 ring-brand-subtle`, `aria-label="Edit value"`.
- Enter (without Shift) saves; Shift+Enter inserts a newline; Esc cancels.
- A character counter `text-body-sm text-content-secondary` appears when length exceeds 1,800 ("1,912 / 2,000").
- Buttons: Save (primary sm, `loading={saving}`, disabled when the trimmed value is empty or unchanged) and Cancel (ghost sm).

**`KeyTermRow` integration:**
- Clicking the value, or pressing Enter or `E` on the focused row, enters edit mode. The value element is a `button` styled as text with `aria-label="Edit {term_name}"`.
- On save, `const ok = await updateValue(...)`; if `ok`, exit edit mode.
- `EditedBadge` (`Badge` tone brand "Edited") shows when `is_edited`. Its `Tooltip` reads "Original AI value: {original_value ?? 'Not found'}".

## 4. Edge cases

| Case | Behaviour |
|---|---|
| Same value submitted | Save disabled client-side; server no-op if it arrives anyway |
| Whitespace-only | Save disabled; server `422` |
| Concurrent edits from two tabs | Last write wins; `original_value` still the first AI value |
| Re-run analysis | Replaces all terms, discarding edits (warned in spec 09) |
| Network failure | Rollback and toast; editor stays open with the typed text |
| Contract deleted | `404`, then toast and redirect to the dashboard |

## 5. Acceptance criteria

- [ ] Editing a value saves in ≤ 2 s and shows the "Edited" badge (US-009).
- [ ] `original_value` holds the AI value after the first edit and is unchanged after a second edit.
- [ ] Esc restores the previous value with no request sent.
- [ ] CSV export (spec 15) contains the edited value with `Edited = Yes`.
