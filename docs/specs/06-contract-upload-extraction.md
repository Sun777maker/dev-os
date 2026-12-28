# 06: Contract Upload & Text Extraction

**Purpose:** The user picks NDA or MSA and drops a PDF. The browser uploads it directly to private Storage, then the server downloads it, extracts page-marked text with `pdf-parse`, enforces the PRD limits and creates the `contracts` row.
**Depends on:** 01–05
**PRD refs:** US-002, FR-02, FR-03, §5 (10 MB / 20 pages / 15k tokens, reject below 100 words). HLD §3.3, §10.4; LLD F4. Index R5 explains the two-step upload.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/(dashboard)/contracts/new/page.tsx` | server: reads `searchParams.resume`; renders `NewContractWizard` |
| `components/contracts/NewContractWizard.tsx` | client: owns wizard state (also used by 07 and 08) |
| `components/contracts/ContractTypeSelect.tsx` | client |
| `components/contracts/UploadDropzone.tsx` | client |
| `components/contracts/UploadProgress.tsx` | client |
| `hooks/useUpload.ts` | client |
| `app/api/contracts/upload-url/route.ts` | route `POST` |
| `app/api/contracts/upload/route.ts` | route `POST` |
| `lib/pdf/extract-text.ts` | server (`import 'server-only'`) |
| `lib/pdf/page-markers.ts` | shared, pure (client-safe; also used by 08, 10) |
| `lib/services/contracts.ts` | add `createContract`, `getContractForResume` |

## 2. End-to-end flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant U as POST /api/contracts/upload-url
  participant S as Supabase Storage
  participant F as POST /api/contracts/upload
  B->>U: { filename, size_bytes, contract_type }
  U-->>B: { contract_id, upload_path, token }
  B->>S: uploadToSignedUrl(upload_path, token, file)
  S-->>B: 200
  B->>F: { contract_id, upload_path, contract_type, original_filename }
  F->>S: download(upload_path) (admin)
  F->>F: validateFileUpload, extractText, limit checks
  F-->>B: 201 { contract }
```

## 3. API routes

### `POST /api/contracts/upload-url`
1. `requireAuth()`, then `enforceRateLimit(user.id, 'upload')` (20 per day).
2. `parseJson(req, uploadUrlSchema)` and `assertSafeFilename(filename)`.
3. `contract_id = randomUUID()` (from `node:crypto`); `upload_path = `${user.id}/${contract_id}/${toSafeFilename(filename)}``.
4. `createAdminClient().storage.from('contracts').createSignedUploadUrl(upload_path)`. An error is `500 INTERNAL_ERROR`.
5. Returns **200** `{ contract_id, upload_path, token }` (`token` from `data.token`).

Errors: `401`, `422 VALIDATION_ERROR` (non-PDF name, size over 10 MB), `400 INVALID_FILE` (blocklisted name), `429`.

### `POST /api/contracts/upload`
`export const runtime = 'nodejs'; export const maxDuration = 60;`
1. `requireAuth()`. No second rate-limit event; the upload was counted at step 1.
2. `parseJson(req, finalizeUploadSchema)`.
3. Path guard: `upload_path` must start with `${user.id}/${contract_id}/` and match `^[0-9a-f-]{36}/[0-9a-f-]{36}/[a-z0-9.-]{1,100}\.pdf$`, otherwise `422 VALIDATION_ERROR`.
4. If a `contracts` row with `id = contract_id` already exists for this user, return **200** with the existing contract (idempotent retry). Otherwise continue.
5. `createAdminClient().storage.from('contracts').download(upload_path)`. An error or no data is `422 UPLOAD_NOT_FOUND`. Then `bytes = new Uint8Array(await data.arrayBuffer())`.
6. `validateFileUpload(bytes, bytes.byteLength)` (spec 04).
7. `const result = await extractText(Buffer.from(bytes))`.
8. Limit checks in this order (each failure **removes the stored object** first, using the admin client):
   - `result.pageCount > 20` → `422 TOO_MANY_PAGES`
   - `result.wordCount < 100` → `422 SCANNED_PDF`
   - `result.tokenEstimate > 15000` → `422 CONTRACT_TOO_LONG`
9. Insert with the user's server client:
   ```ts
   { id: contract_id, user_id: user.id, name: deriveName(original_filename), original_filename,
     contract_type, status: 'uploaded', contract_text: result.text, page_count: result.pageCount,
     word_count: result.wordCount, token_estimate: result.tokenEstimate,
     file_path: upload_path, file_size_bytes: bytes.byteLength }
   ```
   `deriveName` strips a trailing `.pdf`, replaces `_` and multiple spaces with a single space, trims, and truncates to 200 characters; an empty result becomes `'Untitled contract'`. If the insert fails, remove the object and return `500`.
10. Returns **201** `{ contract: { id, name, contract_type, status, page_count, word_count, token_estimate, has_file: true } }`.

A `PDF_PARSE_FAILED` from step 7 also removes the object.

## 4. Text extraction (`lib/pdf/extract-text.ts`)

```ts
import 'server-only';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import { ApiError } from '@/lib/utils/api-error';
import { MAX_PAGES } from '@/lib/security/tokenLimiter';
import { joinPages } from './page-markers';

interface TextItem { str: string; transform: number[] }
export interface ExtractResult { text: string; pages: string[]; pageCount: number; wordCount: number; tokenEstimate: number }

export async function extractText(buffer: Buffer): Promise<ExtractResult> {
  const pages: string[] = [];
  try {
    const result = await pdf(buffer, {
      max: MAX_PAGES + 1,                       // stop early on oversize documents
      pagerender: async (pageData: { pageIndex: number; getTextContent: (o: object) => Promise<{ items: TextItem[] }> }) => {
        const content = await pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
        let lastY: number | undefined; let text = '';
        for (const item of content.items) {
          const y = item.transform[5];
          text += lastY === undefined || lastY === y ? (text && !text.endsWith(' ') ? ' ' : '') + item.str : '\n' + item.str;
          lastY = y;
        }
        pages[pageData.pageIndex] = normalisePage(text);
        return text;
      },
    });
    const pageCount = result.numpages;
    const cleanPages = pages.slice(0, Math.min(pageCount, MAX_PAGES + 1)).map((p) => p ?? '');
    const text = joinPages(cleanPages);
    const wordCount = cleanPages.join(' ').split(/\s+/).filter(Boolean).length;
    return { text, pages: cleanPages, pageCount, wordCount, tokenEstimate: Math.ceil(text.length / 4) };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = err instanceof Error ? err.message : '';
    throw new ApiError('PDF_PARSE_FAILED', /password/i.test(msg)
      ? 'This PDF is password-protected. Remove the password and upload again.'
      : "We couldn't read this PDF. It may be damaged or password-protected.", 422);
  }
}

function normalisePage(t: string) {
  return t.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
```

The `pagerender` parameter type is declared locally because `@types/pdf-parse` types it loosely. If it does not match, cast the options object `as Parameters<typeof pdf>[1]`.

### `lib/pdf/page-markers.ts` (pure)

```ts
export const PAGE_MARKER = /^\[PAGE (\d+)\]$/m;
export function joinPages(pages: string[]): string { return pages.map((t, i) => `[PAGE ${i + 1}]\n${t}`).join('\n\n'); }
export function splitPages(text: string): { page: number; text: string }[] {
  const parts = text.split(/^\[PAGE (\d+)\]\n?/m);   // ['', '1', 'p1 text', '2', 'p2 text', ...]
  const out: { page: number; text: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) out.push({ page: Number(parts[i]), text: (parts[i + 1] ?? '').trim() });
  return out.length ? out : [{ page: 1, text: text.trim() }];
}
export function normaliseForMatch(s: string): string {
  return s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();
}
```

## 5. UI

### `/contracts/new` page
- `searchParams.resume` (a UUID) loads the contract with `getContractForResume(supabase, user.id, id)` (columns `id,name,contract_type,status,page_count,word_count`). Its status determines the start:
  - `uploaded`: the wizard starts at the **Preview** step with that contract.
  - `completed`: `redirect('/contracts/{id}')`.
  - Not found: the wizard starts fresh.
- Page container: `mx-auto w-full max-w-3xl px-4 py-8 md:px-8`. Heading `text-h5` "Review a contract", then a three-step indicator ("1 Upload · 2 Choose terms · 3 Analyse", `text-body-sm`; the current step is `text-brand font-medium`, others `text-content-secondary`).

### `NewContractWizard` (client) state
```ts
type Step = 'upload' | 'preview' | 'processing';
{ step: Step; contractType: ContractType | null; contract: { id; name; page_count; word_count } | null; customTerms: string[] }
```

### `ContractTypeSelect`
- A `role="radiogroup"` of two radio cards (`Card p-4`; selected is `border-brand bg-brand-subtle`):
  - "NDA — Non-Disclosure Agreement: confidentiality, permitted disclosures, term"
  - "MSA — Master Services Agreement: scope, payment, liability, termination"
- Arrow keys move the selection. It is required; the dropzone stays disabled until a type is chosen, with the hint "Choose a contract type first".

### `UploadDropzone`
- A `<label>` wraps a visually hidden `<input type="file" accept="application/pdf,.pdf">`.
- The zone is `rounded-card border-2 border-dashed border-line-strong bg-surface-subtle p-12 text-center`. During drag-over it becomes `border-brand bg-brand-subtle` with the copy "Drop to upload".
- Content: a 24px `Upload` icon; the title "Upload a contract" (`text-body-lg`); the helper "Drag a PDF here or browse" (`text-body-sm text-content-secondary`); a primary `Button` "Choose PDF"; and the limits line "PDF with selectable text · max 10 MB · max 20 pages".
- Client checks before any request:

  | Problem | Message |
  |---|---|
  | More than one file | "Upload one PDF at a time." |
  | Not `.pdf` or not `application/pdf` | "Only PDF files are supported." |
  | Empty file | "This file is empty." |
  | Over 10,485,760 bytes | "Files are limited to 10 MB." |

  The error shows as `text-body-sm text-danger` below the zone and the zone stays usable.

### `hooks/useUpload.ts`
```ts
type UploadState = 'idle' | 'uploading' | 'extracting' | 'done' | 'error';
function useUpload(): { state; error?: { code: string; message: string }; contract?: UploadedContract; fileName?: string; upload(file: File, type: ContractType): Promise<void>; reset(): void }
```
`upload` runs these steps:
1. `state='uploading'`.
2. `apiFetch('/api/contracts/upload-url', …)`.
3. `createClient().storage.from('contracts').uploadToSignedUrl(upload_path, token, file, { contentType: 'application/pdf' })`. An error becomes `{ code:'INTERNAL_ERROR', message:'Upload failed. Check your connection and try again.' }`.
4. `state='extracting'`, then `apiFetch('/api/contracts/upload', …)`.
5. `state='done'` with the contract. Errors set `state='error'` with `friendlyMessage(code, message)`. The `File` object is kept so "Try again" re-runs `upload(file, type)`.

### `UploadProgress`
- A file card: a 40px `FileText` tile on `bg-surface-subtle`, then the name (truncate) and `formatBytes`.
- Below it, an **indeterminate** bar (`h-1 rounded-badge bg-brand-subtle` with an animated `bg-brand` segment) labelled "Uploading…" then "Extracting text…" (`aria-live="polite"`). No percentages, because `uploadToSignedUrl` exposes no progress events.
- In the error state: `Alert` danger with the message and the buttons "Try again" and "Choose a different file".
- On `done`: the wizard moves to `step='preview'` (spec 07), showing "{page_count} pages · {word_count} words extracted" with a success badge "Text extracted".

## 6. Edge cases

| Case | Result |
|---|---|
| Scanned or image-only PDF | `422 SCANNED_PDF` "Scanned PDFs are not supported yet."; object removed |
| 21+ pages | `422 TOO_MANY_PAGES`; parse stops after 21 pages |
| Password-protected PDF | `422 PDF_PARSE_FAILED` with the password message |
| `.exe` renamed to `.pdf` | Bucket MIME check or the magic-byte check gives `400 INVALID_FILE` |
| Network drop after storage upload | "Try again" requests a **new** upload URL. The first object is orphaned (see 13 §6) |
| Finalize retried after a timeout | Idempotent: an existing contract id returns 200 |
| Tampered `upload_path` (another user's folder) | `422 VALIDATION_ERROR` (path guard) |
| User leaves after upload | Contract stays `uploaded`; the dashboard row resumes at Preview |
| Duplicate filename | Allowed (unique by `contract_id`) |

## 7. Acceptance criteria

- [ ] A 5-page text PDF under 10 MB creates a `contracts` row with `status='uploaded'`, `page_count=5`, `[PAGE 1]`…`[PAGE 5]` markers in `contract_text`, and an object at `file_path`.
- [ ] A 9.5 MB PDF uploads successfully in production. The request body to `/api/contracts/upload` is JSON under 1 KB.
- [ ] Scanned, 21-page, over-10 MB and non-PDF files show the exact PRD messages; no row is created and no object is left behind for server-side rejections.
- [ ] The dropzone is keyboard operable (Tab, then Enter or Space opens the picker).
- [ ] No progress percentage is displayed.
