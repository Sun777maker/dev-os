'use client'

import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils/cn'

export interface TabItem<T extends string> {
  id: T
  label: string
  disabled?: boolean
  /** Explains why a tab is disabled. */
  hint?: string
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
  idPrefix = 'tab',
}: {
  tabs: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  label: string
  className?: string
  idPrefix?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabled = tabs.map((t, i) => (t.disabled ? -1 : i)).filter((i) => i >= 0)
    const pos = enabled.indexOf(index)
    let next = index
    if (e.key === 'ArrowRight') next = enabled[(pos + 1) % enabled.length]
    else if (e.key === 'ArrowLeft') next = enabled[(pos - 1 + enabled.length) % enabled.length]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[enabled.length - 1]
    else return
    e.preventDefault()
    if (next === undefined) return
    refs.current[next]?.focus()
    onChange(tabs[next].id)
  }

  return (
    <div role="tablist" aria-label={label} className={cn('flex gap-4 border-b border-line', className)}>
      {tabs.map((tab, i) => {
        const selected = tab.id === value
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            disabled={tab.disabled}
            title={tab.disabled ? tab.hint : undefined}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              '-mb-px h-10 border-b-2 px-1 text-body-sm font-medium transition-colors duration-fast',
              selected
                ? 'border-brand text-brand'
                : 'border-transparent text-content-secondary hover:text-content-primary',
              'disabled:cursor-not-allowed disabled:text-content-disabled disabled:hover:text-content-disabled',
            )}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}
