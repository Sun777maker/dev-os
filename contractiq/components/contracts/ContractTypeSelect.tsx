'use client'

import { useRef, type KeyboardEvent } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { ContractType } from '@/types/domain'

const OPTIONS: { id: ContractType; title: string; description: string }[] = [
  { id: 'NDA', title: 'NDA — Non-Disclosure Agreement', description: 'Confidentiality, permitted disclosures, term' },
  { id: 'MSA', title: 'MSA — Master Services Agreement', description: 'Scope, payment, liability, termination' },
]

export function ContractTypeSelect({
  value,
  onChange,
  disabled = false,
}: {
  value: ContractType | null
  onChange: (type: ContractType) => void
  disabled?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
    const next = (index + dir + OPTIONS.length) % OPTIONS.length
    refs.current[next]?.focus()
    onChange(OPTIONS[next].id)
  }

  const focusIndex = Math.max(0, OPTIONS.findIndex((o) => o.id === value))

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-body-sm text-content-secondary">Contract type</legend>
      <div role="radiogroup" aria-label="Contract type" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {OPTIONS.map((opt, i) => {
          const selected = value === opt.id
          return (
            <button
              key={opt.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={i === focusIndex ? 0 : -1}
              onClick={() => onChange(opt.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                'flex items-start gap-3 rounded-card border bg-surface-card p-4 text-left transition-colors duration-fast',
                'disabled:cursor-not-allowed disabled:opacity-60',
                selected ? 'border-brand bg-brand-subtle' : 'border-line hover:border-line-strong hover:bg-surface-subtle',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                  selected ? 'border-brand bg-brand text-content-inverse' : 'border-line-strong bg-surface-card',
                )}
              >
                {selected ? <Check size={12} strokeWidth={2.5} /> : null}
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-body-lg text-content-primary">{opt.title}</span>
                <span className="text-body-sm text-content-secondary">{opt.description}</span>
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
