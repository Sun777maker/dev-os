'use client'

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils/cn'
import type { KeyTerm } from '@/types/domain'
import { ConfidenceBadge } from './ConfidenceBadge'
import { EditedBadge } from './EditedBadge'
import { InlineEditor } from './InlineEditor'
import { LowConfidenceWarning } from './LowConfidenceWarning'
import { PageChip } from './PageChip'
import { useWhyId, WhyPanel, WhyToggle } from './WhyDisclosure'

export function KeyTermRow({
  term,
  saving,
  onNavigate,
  onSave,
}: {
  term: KeyTerm
  saving: boolean
  onNavigate: (page: number, highlight: string | null) => void
  onSave: (id: string, value: string) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [whyOpen, setWhyOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [clamped, setClamped] = useState(false)
  const valueRef = useRef<HTMLSpanElement>(null)
  const autoNavigated = useRef(false)
  const whyId = useWhyId()
  const low = term.confidence_score < 0.5

  useLayoutEffect(() => {
    const el = valueRef.current
    if (!el || expanded) return
    setClamped(el.scrollHeight > el.clientHeight + 1)
  }, [term.value, expanded, editing])

  useEffect(() => {
    autoNavigated.current = false
  }, [term.id])

  function navigateOnceIfLow() {
    if (low && term.page_number !== null && !autoNavigated.current) {
      autoNavigated.current = true
      onNavigate(term.page_number, term.source_sentence)
    }
  }

  async function save(value: string) {
    const ok = await onSave(term.id, value)
    if (ok) setEditing(false)
  }

  function onRowKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (editing || e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
      e.preventDefault()
      setEditing(true)
    }
  }

  return (
    <li
      tabIndex={0}
      aria-label={`${term.term_name}${low ? ', needs review' : ''}`}
      onFocus={(e) => {
        if (e.target === e.currentTarget) navigateOnceIfLow()
      }}
      onKeyDown={onRowKeyDown}
      className="flex flex-col gap-2 border-b border-line px-4 py-3 outline-none focus-visible:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand focus-visible:ring-offset-0"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <h3 className="text-body-lg text-content-primary">{term.term_name}</h3>
          {term.is_custom ? <Badge tone="accent">Custom</Badge> : null}
          {term.is_edited ? <EditedBadge originalValue={term.original_value} /> : null}
          {low ? <LowConfidenceWarning /> : null}
        </div>
        <ConfidenceBadge score={term.confidence_score} />
      </div>

      {editing ? (
        <InlineEditor
          initialValue={term.value ?? ''}
          saving={saving}
          onSave={save}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Edit ${term.term_name}`}
            className="-mx-1 w-full rounded-badge px-1 text-left transition-colors duration-fast hover:bg-surface-subtle"
          >
            <span
              ref={valueRef}
              className={cn(
                'block whitespace-pre-wrap break-words text-body-lg',
                term.value === null ? 'italic text-content-secondary' : 'text-content-primary',
                !expanded && 'line-clamp-4',
              )}
            >
              {term.value ?? 'Not found in document'}
            </span>
          </button>
          {clamped || expanded ? (
            <button
              type="button"
              onClick={() => setExpanded((x) => !x)}
              className="text-body-sm font-medium text-brand hover:underline"
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1">
        <PageChip
          page={term.page_number}
          onClick={() => term.page_number !== null && onNavigate(term.page_number, term.source_sentence)}
        />
        <WhyToggle
          open={whyOpen}
          controls={whyId}
          onToggle={() => {
            setWhyOpen((o) => !o)
            if (!whyOpen) navigateOnceIfLow()
          }}
        />
      </div>
      <WhyPanel id={whyId} open={whyOpen} sentence={term.source_sentence} />
    </li>
  )
}
