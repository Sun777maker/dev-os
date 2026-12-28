# 01: Project Foundations

**Purpose:** The shared building blocks every feature uses: dependencies, config, design tokens, API error handling, validation schemas, domain types, client fetch helper and UI primitives.
**Depends on:** `/frontend-setup` scaffold (Stage 3). This spec **extends** that scaffold and never recreates the Supabase clients.
**PRD refs:** NFRs in §5 (accessibility, error handling, browser support).

---

## 1. Dependencies (merge into `package.json`)

Keep every version pinned by `/frontend-setup`. Add:

| Package | Version | Kind | Used by |
|---|---|---|---|
| `react-pdf` | `7.7.3` | dependency | 10 Document viewer (brings `pdfjs-dist@3.11.174`) |
| `server-only` | `^0.0.1` | dependency | Guards server modules from client import |

No other runtime dependencies. Test dependencies are listed in spec 18 and added only when tests are requested.

## 2. Files to create or modify

| Path | Action |
|---|---|
| `next.config.mjs` | **Replace** with §3 |
| `tailwind.config.ts` | **Modify**: add `success.text`, `warning.text` and `shadow` tokens (§4) |
| `app/globals.css` | **Modify**: add the reduced-motion rule and the `mark` style (§4) |
| `app/layout.tsx` | **Modify**: wrap `children` in `<ToastProvider>` |
| `app/not-found.tsx` | Create: global 404 |
| `app/api/health/route.ts` | Create: `GET` → `{ status: 'ok' }` |
| `lib/utils/api-error.ts` | Create |
| `lib/utils/handle-route.ts` | Create |
| `lib/utils/parse.ts` | Create |
| `lib/utils/validation.ts` | Create: **all** Zod schemas (§6) |
| `lib/utils/env.ts` | Create |
| `lib/utils/api-client.ts` | Create (client-safe) |
| `lib/utils/error-messages.ts` | Create (client-safe) |
| `lib/utils/format.ts` | Create (client-safe) |
| `lib/utils/safe-redirect.ts` | Create (client-safe) |
| `types/index.ts` | **Modify**: keep `ApiError`; re-export from `domain.ts` |
| `types/domain.ts` | Create |
| `types/database.ts` | Create (see 02) |
| `types/pdf-parse.d.ts` | Create |
| `components/ui/*` | Create primitives (§8) |

## 3. `next.config.mjs` (complete file)

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse'],
  },
  webpack: (config) => {
    // react-pdf / pdfjs-dist optionally require 'canvas' (Node only). Not needed in the browser.
    config.resolve.alias = { ...(config.resolve.alias || {}), canvas: false };
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
```

## 4. Design tokens (use these classes, never hex)

`tailwind.config.ts` from `/frontend-setup` is the token source; `docs/design.md` wins on values. **Add** to `theme.extend.colors` (AA-contrast text variants; the 500-level green and yellow fail 4.5:1 on white):

```ts
success: { DEFAULT: '#13A10E', subtle: '#E7F6E7', text: '#0D720A' },
warning: { DEFAULT: '#FFAA33', subtle: '#FFF9F0', text: '#854D00' },
```

and to `theme.extend`:

```ts
boxShadow: {
  xs: '0 1px 2px rgba(7, 10, 14, 0.06)',
  sm: '0 1px 3px rgba(7, 10, 14, 0.08), 0 1px 2px rgba(7, 10, 14, 0.04)',
  md: '0 4px 12px rgba(7, 10, 14, 0.08)',
  lg: '0 12px 32px rgba(7, 10, 14, 0.14)',
},
```

**Semantic mapping** (HLD name → class to use):

| Role | HLD name | Tailwind class |
|---|---|---|
| Page background | `canvas` | `bg-surface-page` |
| Pane, card, modal, input | `surface` | `bg-surface-card` |
| Sunken, hover row, chip | — | `bg-surface-subtle` |
| Primary text | `ink` | `text-content-primary` |
| Secondary text, labels, metadata | `ink-muted` | `text-content-secondary` |
| Placeholder, disabled (never body text) | `ink-subtle` | `text-content-disabled` / `placeholder:text-content-disabled` |
| Text on brand or danger | — | `text-content-inverse` |
| Divider, default border | `line` | `border-line` |
| Input or hover border | `line-strong` | `border-line-strong` |
| Primary action | `brand` | `bg-brand hover:bg-brand-hover active:bg-brand-active` |
| Selected or wash | `brand-subtle` | `bg-brand-subtle text-brand` |
| Success (confidence ≥ 80%) | `success` | `bg-success-subtle text-success-text`, icon `text-success` |
| Warning (50–79%, mismatch banner) | `warning` | `bg-warning-subtle text-warning-text border-warning`, icon `text-warning` |
| Danger (< 50%, errors) | `danger` | `bg-danger-subtle text-danger`, solid `bg-danger hover:bg-danger-hover text-content-inverse` |
| Custom-term badge | `accent` | `bg-accent-subtle text-accent` |
| Page title | H5 | `text-h5` (24/32, weight 500) |
| Body | Paragraph | `text-body-lg` (16/24, weight 500) |
| Caption, label, metadata | Small | `text-body-sm` (12/18, weight 400) |
| Marketing headline only | H1–H2 | `text-h1`, `text-h2` |
| Radius | badge / button / input / card / modal | `rounded-badge` (4) / `rounded-button` (6) / `rounded-input` (6) / `rounded-card` (8) / `rounded-modal` (12) |
| Spacing | 4px grid | Tailwind scale only (`gap-2`=8, `p-4`=16, `gap-6`=24, `gap-10`=40) |
| Motion | fast / panel | `duration-fast` (150 ms), `duration-panel` (250 ms) |

Add to `app/globals.css` inside `@layer base`:

```css
mark { @apply rounded-badge bg-warning-subtle text-content-primary; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
```

Icons: `lucide-react` only, `size={16}` inline and `size={20}` standalone, `strokeWidth={1.75}`, `aria-hidden` when decorative.

## 5. API error handling

### `lib/utils/api-error.ts`

```ts
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly retryAfterSeconds?: number,
  ) { super(message); this.name = 'ApiError'; }
}

export function errorResponse(code: string, message: string, status: number, headers?: HeadersInit): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}
```

### `lib/utils/handle-route.ts`

```ts
import type { NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { ApiError, errorResponse } from './api-error';

export type RouteContext<P extends Record<string, string> = Record<string, string>> = { params: P };

export function handleRoute<P extends Record<string, string> = Record<string, string>>(
  handler: (req: NextRequest, ctx: RouteContext<P>) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        const headers = err.retryAfterSeconds ? { 'Retry-After': String(err.retryAfterSeconds) } : undefined;
        return errorResponse(err.code, err.message, err.status, headers);
      }
      if (err instanceof ZodError) {
        const issue = err.issues[0];
        const field = issue?.path.join('.');
        return errorResponse('VALIDATION_ERROR', field ? `${field}: ${issue.message}` : issue?.message ?? 'Invalid request', 422);
      }
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}:`, err instanceof Error ? err.message : 'unknown error');
      return errorResponse('INTERNAL_ERROR', 'Internal server error', 500);
    }
  };
}
```

Never log request bodies, contract text, tokens or keys.

### `lib/utils/parse.ts`

- `parseJson<T>(req: Request, schema: ZodType<T>): Promise<T>`: `await req.json()` inside try; on a JSON syntax error it throws `ApiError('VALIDATION_ERROR','Request body must be valid JSON',422)`; then `schema.parse`.
- `parseQuery<T>(req: NextRequest, schema): T`: `schema.parse(Object.fromEntries(req.nextUrl.searchParams))`.
- `parseId(id: string): string`: `idSchema.safeParse(id)`; on failure throws `ApiError('NOT_FOUND','Not found',404)`.

### Standard error codes (all specs use only these)

| Code | Status | Default message |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Field-specific |
| `UNAUTHORIZED` | 401 | Please sign in. |
| `INVALID_CREDENTIALS` | 401 | Email or password is incorrect. |
| `EMAIL_NOT_CONFIRMED` | 403 | Please confirm your email first. |
| `NOT_FOUND` | 404 | Not found |
| `RATE_LIMITED` | 429 | You're doing that too often. Try again in {n} minutes. |
| `USAGE_LIMIT_REACHED` | 402 | You've used all {quota} analyses on your {plan} plan. |
| `PROMPT_INJECTION` | 400 | That message can't be processed. Rephrase your question about the contract. |
| `INVALID_FILE` | 400 | Only PDF files are supported. |
| `FILE_TOO_LARGE` | 413 | Files are limited to 10 MB. |
| `TOO_MANY_PAGES` | 422 | Contracts are limited to 20 pages. |
| `SCANNED_PDF` | 422 | Scanned PDFs are not supported yet. |
| `CONTRACT_TOO_LONG` | 422 | This contract is too long for now — longer contract support is coming. |
| `PDF_PARSE_FAILED` | 422 | We couldn't read this PDF. It may be damaged or password-protected. |
| `UPLOAD_NOT_FOUND` | 422 | The uploaded file wasn't found. Please upload again. |
| `ALREADY_PROCESSING` | 409 | This contract is already being analysed. |
| `CONTRACT_NOT_READY` | 409 | This contract hasn't finished processing. |
| `AI_UNAVAILABLE` | 502 | We couldn't analyse this contract. Try again in a few minutes. |
| `AI_INVALID_OUTPUT` | 422 | We couldn't analyse this contract. Try again in a few minutes. |
| `SERVICE_UNAVAILABLE` | 503 | The service is busy. Try again shortly. |
| `CONFIG_ERROR` | 500 | Server is not configured. |
| `INTERNAL_ERROR` | 500 | Internal server error |

## 6. `lib/utils/validation.ts` (single home for all Zod schemas)

```ts
import { z } from 'zod';

export const idSchema = z.string().uuid();
export const contractTypeSchema = z.enum(['NDA', 'MSA']);
export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email').max(254);
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters');

export const loginSchema = z.object({ email: emailSchema, password: passwordSchema });
export const signupSchema = z
  .object({ email: emailSchema, password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const uploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(255).regex(/\.pdf$/i, 'Only PDF files are supported'),
  size_bytes: z.number().int().min(1).max(10_485_760, 'Files are limited to 10 MB'),
  contract_type: contractTypeSchema,
});
export const finalizeUploadSchema = z.object({
  contract_id: idSchema,
  upload_path: z.string().min(1).max(400),
  contract_type: contractTypeSchema,
  original_filename: z.string().trim().min(1).max(255),
});

export const customTermSchema = z.string().trim().min(2, 'Use at least 2 characters').max(60, 'Use at most 60 characters');
export const processContractSchema = z.object({
  custom_terms: z.array(customTermSchema).max(5, 'Up to 5 custom terms').default([]),
}).refine((v) => new Set(v.custom_terms.map((t) => t.toLowerCase())).size === v.custom_terms.length,
  { path: ['custom_terms'], message: 'Custom terms must be unique' });

export const listContractsQuerySchema = z.object({
  sort: z.enum(['created_at', 'name', 'contract_type']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export const updateKeyTermSchema = z.object({ value: z.string().trim().min(1, 'Value is required').max(2000) });
export const chatMessageSchema = z.object({ message: z.string().trim().min(1, 'Type a question').max(2000, 'Questions are limited to 2,000 characters') });
export const feedbackSchema = z.object({
  contract_id: idSchema,
  rating: z.enum(['up', 'down']),
  comment: z.string().trim().max(1000).optional().transform((v) => (v ? v : undefined)),
});
export const exportQuerySchema = z.object({ format: z.literal('csv') });
```

## 7. Other shared modules

- **`lib/utils/env.ts`** (`import 'server-only'`):
  - `getOpenAIKey(): string` throws `ApiError('CONFIG_ERROR','Server is not configured.',500)` when the key is empty.
  - `getMaxChatHistory(): number` parses `MAX_CHAT_HISTORY`; non-numeric falls back to 100; the result is clamped to 1–200.
- **`lib/utils/api-client.ts`** (client):
  - `export class ClientApiError extends Error { code; status }`
  - `apiFetch<T>(input: string, init?: RequestInit): Promise<T>` sends JSON headers when `init.body` is a string. When the response is not ok, it parses the `{error}` envelope (falling back to `INTERNAL_ERROR`). On status 401 it sets `window.location.href = '/login?next=' + encodeURIComponent(location.pathname)`, then throws `ClientApiError`. Status 204 returns `undefined as T`.
- **`lib/utils/error-messages.ts`**: `friendlyMessage(code: string, fallback?: string): string` maps every code in §5 to its default message, otherwise returns `fallback ?? 'Something went wrong. Try again.'`.
- **`lib/utils/format.ts`**:
  - `formatBytes(n)` returns `"87 KB"` or `"2.4 MB"`.
  - `formatDate(iso)` returns `"Jun 24, 2026"` (`Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })`).
  - `formatRelative(iso)` returns `"3 days ago"` (`Intl.RelativeTimeFormat`).
  - `confidencePercent(score)` returns `Math.round(score * 100)`.
  - `confidenceBand(score)` returns `'high'` (≥ 0.8), `'medium'` (≥ 0.5) or `'low'`.
- **`lib/utils/safe-redirect.ts`**: `safeNext(next: string | null | undefined, fallback = '/dashboard')` returns `next` only if it starts with `/`, does not start with `//` or `/\`, and contains no `://`; otherwise it returns `fallback`.
- **`types/pdf-parse.d.ts`**:
  ```ts
  declare module 'pdf-parse/lib/pdf-parse.js' {
    import pdf from 'pdf-parse';
    export default pdf;
  }
  ```

## 8. Domain types (`types/domain.ts`)

```ts
export type ContractType = 'NDA' | 'MSA';
export type DetectedType = ContractType | 'OTHER';
export type ContractStatus = 'uploaded' | 'processing' | 'completed' | 'error';
export type Plan = 'trial' | 'starter' | 'growth' | 'pro';

export interface ContractListItem { id: string; name: string; contract_type: ContractType; status: ContractStatus; page_count: number; created_at: string; updated_at: string; processed_at: string | null; }
export interface ContractDetail extends ContractListItem { original_filename: string; detected_type: DetectedType | null; error_message: string | null; word_count: number; file_size_bytes: number; has_file: boolean; }
export interface KeyTerm { id: string; term_name: string; value: string | null; original_value: string | null; page_number: number | null; confidence_score: number; source_sentence: string | null; is_custom: boolean; is_edited: boolean; edited_at: string | null; sort_order: number; }
export interface ChatMessage { id: string; role: 'user' | 'assistant'; content: string; cited_pages: number[]; created_at: string; }
export interface Feedback { id: string; rating: 'up' | 'down'; comment: string | null; updated_at: string; }
export interface DashboardStats { total: number; by_type: Record<ContractType, number>; by_status: Record<ContractStatus, number>; }
```

`confidence_score` arrives from PostgREST as a string for `numeric` columns. Service mappers always convert it with `Number(row.confidence_score)`.

## 9. UI primitives (`components/ui/`)

Every interactive primitive has hover, `focus-visible` (global ring), active, disabled, loading and error states.

| Component | Props | Spec |
|---|---|---|
| `Button.tsx` | `variant: 'primary'\|'secondary'\|'ghost'\|'danger'`, `size: 'sm'\|'md'\|'lg'`, `loading?`, `icon?`, plus native props | Heights: sm `h-8` (32), md `h-10` (40), lg `h-11` (44). `rounded-button px-4 text-body-sm font-medium`. Primary is `bg-brand text-content-inverse shadow-xs hover:bg-brand-hover`. Secondary is `border border-line bg-surface-card hover:bg-surface-subtle`. Ghost is `hover:bg-surface-subtle`. Danger is `bg-danger hover:bg-danger-hover text-content-inverse`. Disabled is `disabled:bg-surface-subtle disabled:text-content-disabled disabled:cursor-not-allowed`. Loading shows a `Spinner` and keeps the width; `aria-busy`. Uses `cn()`; `forwardRef` |
| `Input.tsx` | `label`, `error?`, `hint?`, native props | Label `text-body-sm text-content-secondary`. Input `h-10 rounded-input border border-line-strong bg-surface-card px-3 text-body-lg placeholder:text-content-disabled focus:border-brand`; on mobile at least 16px. Error sets `border-danger aria-invalid aria-describedby` and shows `text-body-sm text-danger` below |
| `Textarea.tsx` | same as Input, plus `autoGrow?`, `maxRows?` | Grows from 1 to `maxRows` (default 6) lines |
| `Badge.tsx` | `tone: 'neutral'\|'brand'\|'success'\|'warning'\|'danger'\|'accent'`, `icon?` | `inline-flex items-center gap-1 rounded-badge px-2 py-0.5 text-body-sm font-medium`; tones per §4 |
| `Card.tsx` | `as?`, `className` | `rounded-card border border-line bg-surface-card` |
| `Tabs.tsx` | `tabs: {id,label}[]`, `value`, `onChange` | `role="tablist"`; arrow keys move focus; selected tab is `text-brand border-b-2 border-brand` |
| `Dialog.tsx` | `open`, `onClose`, `title`, `description?`, `children`, `footer` | `role="dialog" aria-modal`; focus trap; Esc closes; restores focus to the trigger; `rounded-modal bg-surface-card shadow-lg p-6 max-w-md`; backdrop `bg-content-primary/40` |
| `Tooltip.tsx` | `content`, `children`, `persistent?` | Shows on hover and focus; `role="tooltip"`; `bg-content-primary text-content-inverse text-body-sm rounded-badge px-2 py-1` |
| `Toast.tsx` | `ToastProvider`, `useToast()` returning `{ show({ tone, message }) }` | Bottom-right stack; 4 s auto-dismiss; `role="status"` (`alert` for danger); `shadow-md rounded-card` |
| `Spinner.tsx` | `size?` | Lucide `Loader2` with `animate-spin`, `aria-hidden` |
| `Skeleton.tsx` | `className` | `animate-pulse rounded-badge bg-surface-subtle` |
| `Alert.tsx` | `tone`, `title?`, `children`, `action?` | Inline banner `rounded-card border p-4` with an icon; tones per §4 |
| `EmptyState.tsx` | `icon`, `title`, `description`, `action?` | Centered in its container; 24px icon in `text-content-secondary`; title `text-body-lg`; description `text-body-sm text-content-secondary` |
| `ErrorState.tsx` | `title`, `message`, `onRetry?` | `Alert` tone danger with a Retry `Button` |

## 10. Health route

`app/api/health/route.ts`: `export const dynamic = 'force-dynamic'`; `GET` returns `Response.json({ status: 'ok' })`. No auth, no DB calls. It is used by Uptime Robot (spec 17) and is the only route besides the auth routes without `requireAuth`.

## 11. Edge cases

- A JSON body that is not JSON returns `422 VALIDATION_ERROR`.
- Missing env vars at runtime return `500 CONFIG_ERROR`, and the build still passes (env is read lazily inside functions, never at module top level).
- A client receiving an HTML error page (for example a platform timeout) gets `apiFetch` throwing `ClientApiError('INTERNAL_ERROR', …)`, which the UI shows as the generic message.

## 12. Acceptance criteria

- [ ] `npm install`, `npx tsc --noEmit`, `npm run lint` and `npm run build` pass.
- [ ] `GET /api/health` returns `200 {"status":"ok"}`.
- [ ] Response headers include all five security headers from §3.
- [ ] A thrown `ApiError` produces the exact envelope; an unknown error produces `500 INTERNAL_ERROR` with no stack trace.
- [ ] A grep for `#[0-9A-Fa-f]{6}` in `components/` and `app/` (excluding `globals.css`) finds nothing.
