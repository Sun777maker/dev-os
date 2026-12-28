'use client'

import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export function Tooltip({
  content,
  children,
  persistent = false,
  side = 'top',
  className,
}: {
  content: ReactNode
  children: ReactNode
  persistent?: boolean
  side?: 'top' | 'bottom'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const visible = persistent || open
  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
      aria-describedby={visible ? id : undefined}
    >
      {children}
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute left-1/2 z-40 w-max max-w-64 -translate-x-1/2 rounded-badge bg-content-primary px-2 py-1 text-body-sm text-content-inverse shadow-md transition-opacity duration-fast',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        hidden={!visible}
      >
        {content}
      </span>
    </span>
  )
}
