# 13: Contract Deletion & Data Retention

**Purpose:** Let users permanently delete a contract and all its data. Purge stored PDFs that have not been accessed for 90 days, and housekeep rate-limit events, with a daily scheduled function.
**Depends on:** 05, 06
**PRD refs:** §5 "PDFs retained 90 days after last access; users may delete at any time"; FR-14. LLD F13; index R8.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/api/contracts/[id]/route.ts` | add `DELETE` |
| `lib/services/contracts.ts` | add `deleteContract` |
| `components/dashboard/DeleteContractDialog.tsx` | client (used by `ContractRowMenu` and `ResultsHeader`) |
| `netlify/functions/daily-maintenance.mts` | Netlify scheduled function (self-contained; no `@/` imports) |

## 2. API: `DELETE /api/contracts/[id]`

1. `requireAuth`; `id = parseId`.
2. `row = select id, file_path from contracts where id=:id and user_id=:uid` (`maybeSingle`). None means `404`.
3. If `row.file_path` exists:
   - Assert it starts with `${user.id}/`; otherwise log and skip removal (never delete outside the user's folder).
   - Run `createAdminClient().storage.from('contracts').remove([row.file_path])`. An error is logged as `[storage] orphan: <path>` and does **not** block deletion.
4. `delete from contracts where id=:id and user_id=:uid`. This cascades to `key_terms`, `custom_key_terms`, `chat_sessions`, `chat_messages` and `user_feedback`, and sets `analysis_usage.contract_id` to null.
5. **204** with no body.

There is no rate limit (a destructive, low-frequency action), and the delete is not idempotent: a second call returns 404.

## 3. UI: `DeleteContractDialog`

Props: `{ contract: { id: string; name: string }; trigger: ReactNode; onDeleted(): void }`

- Uses the `Dialog` primitive. Title: "Delete contract?" Body: "Delete '{name}'? This removes the PDF, extracted terms and chat history. This can't be undone."
- Buttons: Cancel (secondary, autofocus) and Delete (danger, `loading` while in flight, disabled after the first click).
- On success, the toast "Contract deleted" is shown, then `onDeleted()`:
  - In the dashboard: `router.refresh()`.
  - In the results page: `router.replace('/dashboard')`.
- On error, the toast `friendlyMessage(code)` is shown and the dialog stays open.

## 4. Daily maintenance (`netlify/functions/daily-maintenance.mts`)

```ts
import { createClient } from '@supabase/supabase-js';

export default async () => {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  // 1) Purge PDFs not accessed for 90 days (text and terms remain until the user deletes the contract)
  const { data: stale, error } = await supabase
    .from('contracts').select('id, file_path')
    .not('file_path', 'is', null).lt('last_accessed_at', cutoff).limit(500);
  if (error) { console.error('[maintenance] select failed', error.code); return new Response('error', { status: 500 }); }
  let purged = 0;
  for (const row of stale ?? []) {
    const { error: rmErr } = await supabase.storage.from('contracts').remove([row.file_path as string]);
    if (rmErr) { console.error('[maintenance] remove failed', row.id); continue; }
    await supabase.from('contracts').update({ file_path: null }).eq('id', row.id);
    purged++;
  }

  // 2) Housekeeping: rate-limit events older than 2 days
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  await supabase.from('rate_limit_events').delete().lt('created_at', twoDaysAgo);

  console.log(`[maintenance] purged ${purged} files`);
  return new Response('ok');
};

export const config = { schedule: '@daily' };
```

- Netlify discovers `netlify/functions/` relative to the build base (`contractiq/`). Scheduled functions run only on published production deploys.
- `.mts` files are not matched by `tsconfig` `include` (`**/*.ts`) or by `next lint`, so they do not affect the Definition of Done.
- After a purge, the results page uses the text viewer (spec 10), because `file_path` is null.

## 5. Edge cases

| Case | Behaviour |
|---|---|
| Storage removal fails on user delete | DB rows are still deleted; the orphan path is logged |
| Delete while processing | Allowed; the process route's final update affects 0 rows and it exits quietly (spec 08) |
| Double click on Delete | Button disabled after the first click |
| Orphaned uploads (upload URL used but never finalized, spec 06) | Not purged automatically in MVP. They are discoverable in the Storage dashboard under `{user_id}/{contract_id}/` with no matching contract row. Listed in spec 17 as an operational check |
| Maintenance batch of more than 500 stale files | Processed over successive days |

## 6. Acceptance criteria

- [ ] Deleting a contract removes its row, all child rows (key terms, custom terms, chat, feedback) and its storage object.
- [ ] The deleted contract disappears from the dashboard; its URL shows not-found.
- [ ] User A cannot delete user B's contract (404).
- [ ] Setting `last_accessed_at` to 91 days ago and invoking the function (Netlify UI "Run now") removes the object and nulls `file_path`; the results page then shows the text fallback.
