'use client'

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { standardTermNames, TERM_LIBRARY } from '@/lib/ai/prompts/term-library'
import type { ContractType } from '@/types/domain'
import { CustomTermInput, MAX_CUSTOM_TERMS } from './CustomTermInput'

export function TermPreviewCard({
  contractType,
  customTerms,
  editable,
  onAdd,
  onRemove,
}: {
  contractType: ContractType
  customTerms: string[]
  editable: boolean
  onAdd: (term: string) => void
  onRemove: (term: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const standard = TERM_LIBRARY[contractType]

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-body-lg font-semibold text-content-primary">
          {editable ? 'Key terms' : "We'll extract these terms"}
        </h2>
        <p className="text-body-sm tabular-nums text-content-secondary">
          {standard.length} standard + {customTerms.length} custom
        </p>
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Standard terms">
        {standard.map((t) => (
          <li
            key={t.name}
            title={t.description}
            className="rounded-badge bg-surface-subtle px-2 py-1 text-body-sm text-content-primary"
          >
            {t.name}
          </li>
        ))}
      </ul>
      {customTerms.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Custom terms">
          {customTerms.map((t) => (
            <li
              key={t}
              className="inline-flex items-center gap-2 rounded-badge border border-line bg-surface-card py-1 pl-2 pr-1 text-body-sm text-content-primary"
            >
              <span>{t}</span>
              <Badge tone="accent">Custom</Badge>
              {editable ? (
                <button
                  type="button"
                  aria-label={`Remove ${t}`}
                  onClick={() => onRemove(t)}
                  className="rounded-badge p-0.5 text-content-secondary transition-colors duration-fast hover:bg-surface-subtle hover:text-content-primary"
                >
                  <X size={14} strokeWidth={1.75} aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {editable ? (
        adding ? (
          <CustomTermInput
            existing={customTerms}
            standard={standardTermNames(contractType)}
            disabled={false}
            onAdd={onAdd}
            onClose={() => setAdding(false)}
          />
        ) : (
          <div>
            <Button
              variant="ghost"
              size="sm"
              icon={<Plus size={16} strokeWidth={1.75} aria-hidden />}
              onClick={() => setAdding(true)}
              disabled={customTerms.length >= MAX_CUSTOM_TERMS}
            >
              Add Key Term
            </Button>
            {customTerms.length >= MAX_CUSTOM_TERMS ? (
              <p className="mt-1 text-body-sm text-content-secondary">Up to 5 custom terms</p>
            ) : null}
          </div>
        )
      ) : null}
    </Card>
  )
}
