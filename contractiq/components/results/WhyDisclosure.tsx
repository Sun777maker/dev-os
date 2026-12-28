'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export function WhyToggle({ open, onToggle, controls }: { open: boolean; onToggle: () => void; controls: string }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="inline-flex h-8 items-center gap-1 rounded-button px-2 text-body-sm text-content-secondary transition-colors duration-fast hover:bg-surface-subtle hover:text-content-primary"
    >
      Why?
      <ChevronDown
        size={14}
        strokeWidth={1.75}
        aria-hidden
        className={cn('transition-transform duration-fast', open && 'rotate-180')}
      />
    </button>
  )
}

export function WhyPanel({ id, open, sentence }: { id: string; open: boolean; sentence: string | null }) {
  if (!open) return <div id={id} hidden />
  return (
    <blockquote
      id={id}
      className="border-l-2 border-brand bg-surface-subtle p-3 text-body-sm text-content-secondary"
    >
      {sentence ?? 'No supporting sentence was found in the document.'}
    </blockquote>
  )
}

export function useWhyId(): string {
  return useId()
}
