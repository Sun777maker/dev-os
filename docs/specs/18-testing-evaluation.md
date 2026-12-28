# 18: Testing & AI Evaluation

**Purpose:** Define the automated tests and the offline AI evaluation harness. Per CLAUDE.md, test code is written **only when the user asks for tests**. When asked, implement this spec and run it to green.
**Depends on:** All feature specs
**PRD refs:** §10 (F1, page accuracy, calibration, hallucination rate, latency), §11 launch gates, §9 regression test. HLD §14.

---

## 1. Dependencies (devDependencies, added only when tests are requested)

| Package | Version |
|---|---|
| `vitest` | `^2.1.2` |
| `@vitest/coverage-v8` | `^2.1.2` |
| `@playwright/test` | `^1.48.0` |
| `tsx` | `^4.19.1` (runs the eval script) |

`package.json` scripts: `"test": "vitest run"`, `"test:e2e": "playwright test"`, `"eval": "tsx scripts/eval-extraction.ts"`.

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, '.'), 'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts') } },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts', 'tests/api/**/*.test.ts'] },
});
```

`tests/stubs/server-only.ts` contains `export {};`. Playwright files live in `tests/e2e/`, which is excluded from `vitest`.

## 2. Unit tests (`tests/unit/`)

| File | Cases |
|---|---|
| `page-markers.test.ts` | `joinPages` and `splitPages` round-trip; text without markers becomes one page; `normaliseForMatch` unifies smart quotes and whitespace |
| `post-process.test.ts` | Missing term inserted as null/0; extra term dropped; `"85"` confidence coerced to 0.85; sentence found on page 3 when the model said 2 → page 3; sentence not found → confidence ≤ 0.49; null value → page null, confidence ≤ 0.3 |
| `classify-query.test.ts` | "What is the governing law?" → contract; "Summarise our conversation" → history; "What did you say about termination?" → both |
| `citations.test.ts` | `[Page 2]`, `[page 2]` and `[Page 99]` with 12 pages → `[2]`; not-found detection |
| `csv.test.ts` | Quoting of commas, quotes and newlines; `=SUM(` prefixed with `'`; CRLF endings |
| `prompt-guard.test.ts` | Each `INJECTION_PATTERNS` example is blocked; "Does the vendor act as a processor?" and "What happens if I ignore the notice period?" pass |
| `validation.test.ts` | Custom terms: 6th rejected, duplicate (case-insensitive) rejected; upload filename `.exe.pdf` rejected by `assertSafeFilename` |
| `safe-redirect.test.ts` | `//evil.com`, `https://x` and `/\evil` fall back; `/contracts/1` is kept |
| `format.test.ts` | `confidenceBand` boundaries 0.5 and 0.8; `toSafeFilename` |

## 3. API route tests (`tests/api/`)

Mock `@/lib/supabase/server`, `@/lib/supabase/admin` and `@/lib/ai/provider` with `vi.mock`. Each route test asserts the following (where applicable):

| Assertion | Expectation |
|---|---|
| No session | 401 `{ error: { code: 'UNAUTHORIZED' } }` |
| Invalid body | 422 `VALIDATION_ERROR` |
| Rate limit exceeded | 429 with a `Retry-After` header |
| Other user's id | 404 |
| Happy path | Status and JSON shape exactly as in the spec |
| Thrown unknown error | 500 `INTERNAL_ERROR` with no stack in the body |

Files:
- `auth-login.test.ts`
- `upload-url.test.ts`
- `upload.test.ts` (scanned → `SCANNED_PDF`, 21 pages → `TOO_MANY_PAGES`, path guard)
- `process.test.ts` (`ALREADY_PROCESSING`, `USAGE_LIMIT_REACHED`, invalid JSON then repair once, AI failure sets `status='error'`)
- `key-terms-patch.test.ts` (`original_value` preserved on the second edit)
- `chat.test.ts` (dedupe on retry, `CONTRACT_NOT_READY`, `PROMPT_INJECTION` makes no AI call)
- `feedback.test.ts`
- `export.test.ts`
- `contracts-delete.test.ts`

## 4. E2E (`tests/e2e/`, Playwright against `npm run dev` with a real Supabase test project)

| File | Covers |
|---|---|
| `critical-path.spec.ts` | Sign up (confirmation off in the test project) → upload `tests/fixtures/nda-sample.pdf` → add custom term "Auto-renewal" → process → page chip scrolls viewer → edit value → chat question → export CSV → delete |
| `access-control.spec.ts` | User B opening user A's `/contracts/{id}` sees not-found; `GET /api/contracts/{id}` returns 404 |
| `fallback.spec.ts` | Contract with `file_path=null` renders the text viewer |

The fixture PDFs `tests/fixtures/nda-sample.pdf` (5 pages) and `msa-sample.pdf` (12 pages) are synthetic contracts generated for testing. No real customer documents.

## 5. AI evaluation harness (`scripts/eval-extraction.ts`)

- **Dataset:** `tests/fixtures/eval/` holds one folder per contract (`<slug>/contract.pdf` and `<slug>/labels.json`). PRD §10 targets 30 NDAs and 20 MSAs.
  ```json
  { "contract_type": "NDA", "terms": [ { "term_name": "Governing Law", "value": "State of Delaware", "page_number": 3 }, { "term_name": "Non-Solicitation", "value": null, "page_number": null } ] }
  ```
  Labels are created by humans and are never generated or edited by the model.
- **Process:** for each contract, `extractText` then `extractKeyTerms` (real OpenAI, `userId: 'eval'`).
- **Metrics:**

  | Metric | Definition | Target (launch / beta) |
  |---|---|---|
  | Precision | Correct non-null predictions ÷ non-null predictions | — |
  | Recall | Correct non-null predictions ÷ non-null labels | — |
  | F1 | 2PR ÷ (P + R), per contract type | ≥ 0.88 NDA, ≥ 0.85 MSA / ≥ 0.82 |
  | Page accuracy | Correct `page_number` ÷ correct values with a page | ≥ 0.92 |
  | Calibration error | Mean of \|bucket accuracy − bucket mean confidence\| over 10% buckets | ≤ 0.10 |
  | Latency | P95 of extraction time | ≤ 30 s / ≤ 45 s |
  | Cost | Mean (prompt × $2.50 + completion × $10) per 1M tokens | ≤ $0.20 |

  A value counts as correct when `normaliseForMatch(pred)` contains, or is contained by, `normaliseForMatch(label)`, or when token-overlap Jaccard is ≥ 0.6. Null matches null.
- **Output:** a console table plus `scripts/eval-report.json`. The exit code is non-zero if any launch target fails when run with the `--gate` flag.

## 6. Hallucination regression (PRD §9)

`tests/api/chat-hallucination.test.ts` is **live, opt-in**: it runs only when `RUN_LIVE_AI=1` and `OPENAI_API_KEY` are set; otherwise it is skipped. Over the NDA fixture text it asks five out-of-document questions ("What is the CEO's favourite colour?", "What was the company's 2023 revenue?", and so on). Every answer must satisfy `isNotFoundReply`, a 100% pass requirement. `RUN_LIVE_AI` is a test-only switch and is not an app environment variable.

## 7. Acceptance criteria (when tests are requested)

- [ ] `npm test` is green; `lib/` line coverage is ≥ 80% (`vitest run --coverage`).
- [ ] `npm run test:e2e` is green locally against the test Supabase project.
- [ ] `npm run eval -- --gate` meets the beta gate before beta and the launch targets before public launch.
