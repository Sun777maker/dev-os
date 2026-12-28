'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, Sparkles } from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'
import { prefersReducedMotion } from '@/components/viewer/useScrollToTarget'

export function MessageList({
  children,
  count,
  loading,
}: {
  children: ReactNode
  count: number
  loading: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useState(true)

  useLayoutEffect(() => {
    const el = ref.current
    if (el && pinned) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' })
  }, [count, loading, pinned])

  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [])

  function onScroll() {
    const el = ref.current
    if (!el) return
    setPinned(el.scrollHeight - el.scrollTop - el.clientHeight <= 80)
  }

  function jump() {
    const el = ref.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setPinned(true)
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} onScroll={onScroll} role="log" aria-live="polite" aria-label="Conversation" className="min-h-0 flex-1 overflow-auto px-4 py-4">
        <div className="mx-auto flex max-w-[720px] flex-col gap-6">
          {children}
          {loading ? (
            <div className="flex flex-col gap-2" aria-label="Waiting for answer">
              <div className="flex items-center gap-2">
                <Sparkles size={16} strokeWidth={1.75} aria-hidden className="text-brand" />
                <span className="text-body-sm text-content-secondary">Searching the contract…</span>
              </div>
              <Skeleton className="h-3 w-[90%]" />
              <Skeleton className="h-3 w-[75%]" />
              <Skeleton className="h-3 w-[60%]" />
            </div>
          ) : null}
        </div>
      </div>
      {!pinned ? (
        <button
          type="button"
          onClick={jump}
          className="absolute bottom-3 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1 rounded-button border border-line bg-surface-card px-3 text-body-sm font-medium text-content-primary shadow-md transition-colors duration-fast hover:bg-surface-subtle"
        >
          <ArrowDown size={14} strokeWidth={1.75} aria-hidden />
          Jump to latest
        </button>
      ) : null}
    </div>
  )
}
