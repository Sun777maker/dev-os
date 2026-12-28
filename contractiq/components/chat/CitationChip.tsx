'use client'

export function CitationChip({
  page,
  onClick,
  variant = 'inline',
}: {
  page: number
  onClick: (page: number) => void
  variant?: 'inline' | 'source'
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(page)}
      aria-label={`Go to page ${page}`}
      className="mx-0.5 inline-flex items-center rounded-badge bg-brand-subtle px-1.5 align-baseline text-body-sm font-medium tabular-nums text-brand transition-colors duration-fast hover:bg-brand hover:text-content-inverse"
    >
      {variant === 'inline' ? `p. ${page}` : `Source: Page ${page}`}
    </button>
  )
}
