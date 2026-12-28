'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, ExternalLink, FileText, MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { Tooltip } from '@/components/ui/Tooltip'
import { cn } from '@/lib/utils/cn'

function ToolButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  active?: boolean
  children: ReactNode
}) {
  return (
    <Tooltip content={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-button text-content-secondary transition-colors duration-fast',
          'hover:bg-surface-subtle hover:text-content-primary disabled:cursor-not-allowed disabled:text-content-disabled disabled:hover:bg-transparent',
          active && 'bg-brand-subtle text-brand',
        )}
      >
        {children}
      </button>
    </Tooltip>
  )
}

const Separator = () => <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line" />

export function ViewerToolbar({
  fileName,
  mode,
  currentPage,
  pageCount,
  zoomPercent,
  fitWidth,
  url,
  onGoTo,
  onZoom,
  onFitWidth,
}: {
  fileName: string
  mode: 'pdf' | 'text'
  currentPage: number
  pageCount: number
  zoomPercent: number
  fitWidth: boolean
  url: string | null
  onGoTo: (page: number) => void
  onZoom: (delta: number) => void
  onFitWidth: () => void
}) {
  const [draft, setDraft] = useState(String(currentPage))
  useEffect(() => setDraft(String(currentPage)), [currentPage])

  function commit() {
    const n = Number.parseInt(draft, 10)
    if (Number.isFinite(n)) onGoTo(Math.min(Math.max(1, n), pageCount))
    else setDraft(String(currentPage))
  }

  return (
    <div
      role="toolbar"
      aria-label="Document controls"
      className="sticky top-0 z-10 flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-surface-card px-2"
    >
      <div className="flex min-w-0 items-center gap-2 px-1">
        <FileText size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-content-secondary" />
        <span className="max-w-[10rem] truncate text-body-sm text-content-primary lg:max-w-[16rem]" title={fileName}>
          {fileName}
        </span>
      </div>
      <Separator />
      <ToolButton label="Previous page" onClick={() => onGoTo(currentPage - 1)} disabled={currentPage <= 1}>
        <ChevronUp size={16} strokeWidth={1.75} aria-hidden />
      </ToolButton>
      <label className="flex items-center gap-1 text-body-sm text-content-secondary">
        <span className="sr-only">Page number</span>
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
          }}
          onBlur={commit}
          className="h-8 w-12 rounded-input border border-line-strong bg-surface-card text-center text-body-sm tabular-nums text-content-primary focus:border-brand"
        />
        <span className="tabular-nums">/ {pageCount}</span>
      </label>
      <ToolButton label="Next page" onClick={() => onGoTo(currentPage + 1)} disabled={currentPage >= pageCount}>
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
      </ToolButton>
      {mode === 'pdf' ? (
        <>
          <Separator />
          <ToolButton label="Zoom out" onClick={() => onZoom(-0.25)} disabled={zoomPercent <= 50}>
            <ZoomOut size={16} strokeWidth={1.75} aria-hidden />
          </ToolButton>
          <span className="w-12 text-center text-body-sm tabular-nums text-content-secondary" aria-live="polite">
            {zoomPercent}%
          </span>
          <ToolButton label="Zoom in" onClick={() => onZoom(0.25)} disabled={zoomPercent >= 200}>
            <ZoomIn size={16} strokeWidth={1.75} aria-hidden />
          </ToolButton>
          <ToolButton label="Fit width" onClick={onFitWidth} active={fitWidth}>
            <MoveHorizontal size={16} strokeWidth={1.75} aria-hidden />
          </ToolButton>
          {url ? (
            <>
              <Separator />
              <Tooltip content="Open in new tab" side="bottom">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open in new tab"
                  className="flex h-8 w-8 items-center justify-center rounded-button text-content-secondary transition-colors duration-fast hover:bg-surface-subtle hover:text-content-primary"
                >
                  <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
                </a>
              </Tooltip>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
