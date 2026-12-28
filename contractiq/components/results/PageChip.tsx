'use client'

import { FileSearch } from 'lucide-react'

export function PageChip({ page, onClick }: { page: number | null; onClick: () => void }) {
  if (page === null) {
    return (
      <span className="inline-flex h-8 items-center px-2 text-body-sm text-content-secondary" aria-label="No page reference">
        —
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Go to page ${page}`}
      className="inline-flex h-8 items-center gap-1 rounded-button px-2 text-body-sm font-medium text-brand transition-colors duration-fast hover:bg-brand-subtle"
    >
      <FileSearch size={16} strokeWidth={1.75} aria-hidden />
      p. {page}
    </button>
  )
}
