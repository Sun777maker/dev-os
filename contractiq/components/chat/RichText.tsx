'use client'

import type { ReactNode } from 'react'
import { CitationChip } from './CitationChip'

// Matches [Page N] citations and **bold** spans. Mirrors CITATION_RE in lib/ai/citations.ts.
const TOKEN_RE = /\[Page\s+(\d+)\]|\*\*(.+?)\*\*/gi

function renderLine(line: string, pageCount: number, onCitation: (page: number) => void, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of line.matchAll(TOKEN_RE)) {
    const index = m.index ?? 0
    if (index > last) out.push(line.slice(last, index))
    if (m[1] !== undefined) {
      const page = Number(m[1])
      out.push(
        page >= 1 && page <= pageCount ? (
          <CitationChip key={`${keyBase}-c${i}`} page={page} onClick={onCitation} />
        ) : (
          m[0]
        ),
      )
    } else {
      out.push(<strong key={`${keyBase}-b${i}`} className="font-semibold">{m[2]}</strong>)
    }
    last = index + m[0].length
    i++
  }
  if (last < line.length) out.push(line.slice(last))
  return out
}

/** Safe mini-renderer: builds React nodes only, never injects HTML. */
export function RichText({
  text,
  pageCount,
  onCitation,
}: {
  text: string
  pageCount: number
  onCitation: (page: number) => void
}) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0)
  return (
    <div className="flex flex-col gap-2 break-words text-body-lg text-content-primary">
      {blocks.map((block, bi) => {
        const lines = block.split('\n')
        const isList = lines.every((l) => /^\s*[-*]\s+/.test(l))
        if (isList) {
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5">
              {lines.map((l, li) => (
                <li key={li}>{renderLine(l.replace(/^\s*[-*]\s+/, ''), pageCount, onCitation, `${bi}-${li}`)}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={bi} className="whitespace-pre-wrap">
            {lines.map((l, li) => (
              <span key={li}>
                {li > 0 ? '\n' : null}
                {renderLine(l, pageCount, onCitation, `${bi}-${li}`)}
              </span>
            ))}
          </p>
        )
      })}
    </div>
  )
}
