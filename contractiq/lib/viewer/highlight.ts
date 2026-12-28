import { normaliseForMatch } from '@/lib/pdf/page-markers'

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c)

/** react-pdf customTextRenderer: wraps text-layer items that are part of the highlight sentence. */
export function buildTextRenderer(highlight: string | null) {
  const target = highlight ? normaliseForMatch(highlight) : ''
  return ({ str }: { str: string }) => {
    const safe = escapeHtml(str)
    const n = normaliseForMatch(str)
    return target && n.length >= 4 && target.includes(n) ? `<mark>${safe}</mark>` : safe
  }
}

/** For TextViewer: returns [start, end) of the sentence in pageText, or null. */
export function findSentence(pageText: string, sentence: string): [number, number] | null {
  const trimmed = sentence.trim()
  if (!trimmed) return null
  const idx = pageText.toLowerCase().indexOf(trimmed.toLowerCase())
  if (idx >= 0) return [idx, idx + trimmed.length]
  const words = trimmed.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (words.length === 0) return null
  const re = new RegExp(words.join('\\s+'), 'i')
  const m = re.exec(pageText)
  return m ? [m.index, m.index + m[0].length] : null
}
