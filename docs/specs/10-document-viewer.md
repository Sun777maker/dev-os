# 10: Document Viewer, Text Fallback & Click-to-Page

**Purpose:** Render the original PDF in-app, with a toolbar, a continuous page list, zoom and page navigation. Fall back to paginated extracted text when the PDF is unavailable or fails to render. Scroll to and highlight a target page and sentence when a key term or chat citation is clicked.
**Depends on:** 09 (and 01 for `react-pdf` and the webpack alias)
**PRD refs:** US-006, FR-06, FR-07, §3 risk "PDF.js rendering failures → text fallback". HLD §6; LLD F8.

---

## 1. Files

| Path | Kind |
|---|---|
| `components/viewer/DocumentPane.tsx` | client: chooses the viewer, owns the toolbar state |
| `components/viewer/ViewerToolbar.tsx` | client |
| `components/viewer/PdfViewer.tsx` | client: loaded with `next/dynamic` (`ssr: false`) |
| `components/viewer/TextViewer.tsx` | client |
| `lib/viewer/highlight.ts` | pure: `escapeHtml`, `buildTextRenderer`, `findSentence` |

## 2. `DocumentPane`

Props: `{ contractId: string; signedUrl: string | null; contractText: string; pageCount: number; fileName: string; target: { page: number; highlight: string | null; nonce: number } | null }`

```ts
const PdfViewer = dynamic(() => import('./PdfViewer'), { ssr: false, loading: () => <Skeleton className="m-6 h-[80vh]" /> });
state: { mode: 'pdf' | 'text'; url: string | null; currentPage: number; scale: number; fitWidth: boolean; refreshedOnce: boolean }
```
- **Initial `mode`:** `'pdf'` if `signedUrl`, else `'text'`.
- **`onLoadError(err)` from `PdfViewer`:** if `!refreshedOnce`, fetch `GET /api/contracts/{id}`, take the fresh `signed_url`, set `refreshedOnce=true` and retry. This covers an expired 1-hour URL. Otherwise set `mode='text'` and show the toast "Showing extracted text — the PDF couldn't be displayed."
- **Fallback note** in text mode, above the content: `Alert` neutral "Showing extracted text (PDF preview unavailable)." It includes a "Download PDF" link only when a URL exists.
- **Layout:** `flex h-full min-h-0 flex-col bg-surface-subtle` containing the toolbar (sticky) and then a scroll container `flex-1 overflow-auto` (`ref` passed down for scrolling).

## 3. `ViewerToolbar` (`h-11 border-b border-line bg-surface-card px-2 flex items-center gap-1`, `role="toolbar" aria-label="Document controls"`)

| Group | Controls |
|---|---|
| File | `FileText` icon and the truncated `fileName` (`text-body-sm`, `title`) |
| Pages | Prev (`ChevronUp`), the page input `currentPage` (`w-12 text-center`, Enter jumps, clamped to 1–N), "/ {N}", Next (`ChevronDown`) |
| Zoom (PDF mode only) | Out (`ZoomOut`, −0.25), percentage label, In (`ZoomIn`, +0.25), Fit width (`MoveHorizontal`); scale range 0.5–2.0 |
| Actions | Open in new tab (`ExternalLink`, `href=url`, `target="_blank" rel="noopener noreferrer"`), PDF mode only |

All controls are ghost 32px icon buttons with `aria-label` and a `Tooltip`; separators are `w-px h-5 bg-line`.

## 4. `PdfViewer` (react-pdf 7.7.3)

```tsx
'use client';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/TextLayer.css';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.js', import.meta.url).toString();
```

Props: `{ url: string; scale: number; fitWidth: boolean; target; scrollRoot: RefObject<HTMLDivElement>; onPageCount(n): void; onCurrentPage(n): void; onLoadError(e: Error): void }`

| Behaviour | Spec |
|---|---|
| Document | `<Document file={url} onLoadSuccess={({numPages}) => onPageCount(numPages)} onLoadError={onLoadError} loading={<Skeleton/>} error={null}>` |
| Width | A `ResizeObserver` on the scroll root gives `containerWidth`; page width is `fitWidth ? containerWidth - 48 : 816 * scale` (letter page at 96 dpi) |
| Pages | Each page sits in `<div id={`pdf-page-${n}`} data-page={n} className="mx-auto my-4 w-fit border border-line bg-surface-card shadow-xs">` |
| Lazy render | An `IntersectionObserver` (root is the scroll container, `rootMargin: '200% 0px'`) adds page numbers to `visible`. Pages outside `visible` render a placeholder `div` with the last known height (default `width * 1.294`). Rendered pages use `<Page pageNumber={n} width={w} renderAnnotationLayer={false} renderTextLayer customTextRenderer={n === target?.page ? renderer : undefined} />` |
| Current page | A second observer (`threshold: 0.5`) reports the most visible page to `onCurrentPage` |
| Target | On `target.nonce` change, `document.getElementById(`pdf-page-${p}`)?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' })`, then a `ring-2 ring-brand` flash on that wrapper for 1200 ms (class toggled via state) |
| Highlight | `renderer = buildTextRenderer(target.highlight)` |
| Render failure | An error on any `<Page>` calls `onLoadError`, which switches to text mode (unusual fonts risk) |

### `lib/viewer/highlight.ts`

```ts
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** react-pdf customTextRenderer: wraps text-layer items that are part of the highlight sentence. */
export function buildTextRenderer(highlight: string | null) {
  const target = highlight ? normaliseForMatch(highlight) : '';
  return ({ str }: { str: string }) => {
    const safe = escapeHtml(str);
    const n = normaliseForMatch(str);
    return target && n.length >= 4 && target.includes(n) ? `<mark>${safe}</mark>` : safe;
  };
}

/** For TextViewer: returns [start, end) of the sentence in pageText, or null. */
export function findSentence(pageText: string, sentence: string): [number, number] | null
// 1) case-insensitive indexOf; 2) regex from the sentence words (escaped) joined by \s+ with flag 'i'; else null.
```

`customTextRenderer` output is inserted as HTML by react-pdf. Every string is passed through `escapeHtml` and the only tag ever added is `<mark>`. This is the single sanctioned HTML path; there is no `dangerouslySetInnerHTML` anywhere.

## 5. `TextViewer`

Props: `{ text: string; target; scrollRoot; onCurrentPage(n): void }`
- `pages = useMemo(() => splitPages(text))` (from `lib/pdf/page-markers.ts`).
- Each page renders as `<section id={`text-page-${p}`} aria-label={`Page ${p}`} className="mx-auto my-4 max-w-[720px] rounded-card border border-line bg-surface-card p-8 shadow-xs">`, containing a page label `text-body-sm text-content-secondary` "Page {p}" and `<p className="whitespace-pre-wrap text-body-lg">`.
- On the target page with a highlight, `findSentence` splits the text into before, `<mark>{match}</mark>` and after, all as React text nodes.
- Scroll and flash behaviour is identical to `PdfViewer`. The current page comes from the same `IntersectionObserver` approach.

## 6. Edge cases

| Case | Behaviour |
|---|---|
| `file_path` null (storage purged after 90 days) | Text mode from the start; note shown; no download link |
| Signed URL expired (tab open over 1 hour) | One silent refresh, then text mode |
| Highlight sentence not on the target page | Scroll and flash only, no error |
| `target.page` > page count | Clamped to the last page |
| 20-page PDF on mobile | Fit width by default below 768px; lazy rendering keeps memory low |
| Reduced motion | Instant scroll, no flash animation (static ring for 1200 ms) |
| Safari without PDF.js worker support | Falls back to text mode |

## 7. Acceptance criteria

- [ ] All pages render with zoom, scroll and page navigation; "p. 4" on a key term scrolls to page 4 and highlights the source sentence (PRD US-003, FR-07).
- [ ] With storage unavailable (`file_path` null), the extracted text renders paginated with page labels (FR-06), and chips still navigate.
- [ ] No console errors on load; `npm run build` succeeds with the worker resolved through `import.meta.url`.
- [ ] A 20-page PDF reaches first page paint in ≤ 3 s on desktop broadband.
- [ ] Toolbar controls are keyboard operable and labelled.
