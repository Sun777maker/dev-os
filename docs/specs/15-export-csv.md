# 15: Export Key Terms to CSV

**Purpose:** Download the key terms of a completed contract as a CSV file. The file is safe from spreadsheet formula injection.
**Depends on:** 09, 11
**PRD refs:** US-011 (download in ≤ 5 s; P2 / v1.1). LLD F12. A PDF summary export is out of scope for this spec (HLD Phase 2 backlog).

---

## 1. Files

| Path | Kind |
|---|---|
| `app/api/contracts/[id]/export/route.ts` | route `GET` |
| `lib/utils/csv.ts` | pure: `toCsv`, `csvCell` |
| `lib/services/export.ts` | server: `buildKeyTermsCsv` |
| `components/results/ExportButton.tsx` | client |

## 2. API: `GET /api/contracts/[id]/export?format=csv`

1. `requireAuth` → `parseId` → `enforceRateLimit(user.id, 'export')` (30 per 10 min, fails open).
2. `parseQuery(req, exportQuerySchema)`; any format other than `csv` returns `422`.
3. `contract = verifyContractOwnership(supabase, user.id, id, 'id,name,status')`. If `status !== 'completed'`, return `409 CONTRACT_NOT_READY`.
4. `terms = listKeyTerms(supabase, id)`.
5. `csv = buildKeyTermsCsv(terms)`.
6. **200** `new Response('\uFEFF' + csv, { headers })` with:
   - `Content-Type: text/csv; charset=utf-8`
   - `Content-Disposition: attachment; filename="{ascii}"; filename*=UTF-8''{encodeURIComponent(utf8Name)}`
   - `Cache-Control: no-store`

   The filename is `{toSafeFilename(name) without .pdf}-key-terms.csv`; `ascii` is that name with non-ASCII characters removed.

## 3. CSV format (`lib/utils/csv.ts`)

```ts
export function csvCell(v: string | number | boolean | null | undefined): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;                 // formula-injection guard
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows: (string | number | boolean | null)[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
```

Columns (header row, then one row per term in `sort_order`):

| Header | Value |
|---|---|
| Term | `term_name` |
| Value | `value`, or empty |
| Page | `page_number`, or empty |
| Confidence (%) | `confidencePercent(confidence_score)` |
| Edited | `Yes` / `No` |
| Original AI value | `original_value` when edited, else empty |
| Custom | `Yes` / `No` |
| Source sentence | `source_sentence`, or empty |

## 4. UI: `ExportButton`

Props: `{ contractId: string; disabled?: boolean }`

- `Button` secondary sm with a `Download` icon, labelled "Export CSV".
- On click:
  1. `fetch` the export URL. A non-ok response is parsed through the error envelope and shown as a toast.
  2. `blob()`, then `URL.createObjectURL`.
  3. A temporary `<a download>` takes its filename from `Content-Disposition` (fallback `key-terms.csv`). Click it, then revoke the object URL.
- The button shows a spinner while in flight. It is hidden unless `completed`.

## 5. Edge cases

| Case | Behaviour |
|---|---|
| Values with commas, quotes or newlines | RFC 4180 quoting |
| Value starting with `=SUM(` | Exported as `'=SUM(` |
| Non-ASCII contract name ("Vertrag Müller") | `filename*` carries the UTF-8 name; the ASCII fallback is `vertrag-m-ller-key-terms.csv` |
| Contract not completed | `409`; the button is not rendered in that state |

## 6. Acceptance criteria

- [ ] Download starts in ≤ 5 s and opens cleanly in Excel and Google Sheets, with UTF-8 characters intact (US-011).
- [ ] Edited values appear with `Edited = Yes` and the original AI value.
- [ ] Formula-like values are neutralised.
