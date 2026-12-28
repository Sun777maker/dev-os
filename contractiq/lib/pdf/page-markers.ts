export const PAGE_MARKER = /^\[PAGE (\d+)\]$/m;

export function joinPages(pages: string[]): string {
  return pages.map((t, i) => `[PAGE ${i + 1}]\n${t}`).join('\n\n');
}

export function splitPages(text: string): { page: number; text: string }[] {
  const parts = text.split(/^\[PAGE (\d+)\]\n?/m); // ['', '1', 'p1 text', '2', 'p2 text', ...]
  const out: { page: number; text: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) out.push({ page: Number(parts[i]), text: (parts[i + 1] ?? '').trim() });
  return out.length ? out : [{ page: 1, text: text.trim() }];
}

export function normaliseForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
