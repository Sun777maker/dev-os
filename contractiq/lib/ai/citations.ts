export const NOT_FOUND_REPLY = 'I cannot find this in the document.';
export const CITATION_RE = /\[Page\s+(\d+)\]/gi;
export const MISSING_CITATION_NOTE = '\n\n(No page citation was provided — verify this in the document.)';

export const isNotFoundReply = (s: string) => s.trim().toLowerCase().startsWith('i cannot find this in the document');

export function extractCitedPages(text: string, pageCount: number): number[] {
  const pages = new Set<number>();
  for (const m of text.matchAll(CITATION_RE)) {
    const p = Number(m[1]);
    if (p >= 1 && p <= pageCount) pages.add(p);
  }
  return [...pages].sort((a, b) => a - b);
}
