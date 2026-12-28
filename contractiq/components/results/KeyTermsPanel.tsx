'use client'

import { RefreshCw, ListChecks } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import type { ContractType, KeyTerm } from '@/types/domain'
import { KeyTermRow } from './KeyTermRow'

export function KeyTermsPanel({
  terms,
  contractType,
  pendingIds,
  onNavigate,
  onSave,
  onReRun,
}: {
  terms: KeyTerm[]
  contractType: ContractType
  pendingIds: Set<string>
  onNavigate: (page: number, highlight: string | null) => void
  onSave: (id: string, value: string) => Promise<boolean>
  onReRun: () => void
}) {
  if (terms.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="No terms extracted"
        description="Run the analysis again to extract key terms."
        action={
          <Button variant="secondary" icon={<RefreshCw size={16} strokeWidth={1.75} aria-hidden />} onClick={onReRun}>
            Re-run analysis
          </Button>
        }
      />
    )
  }

  const needsReview = terms.filter((t) => t.confidence_score < 0.5).length
  const standard = terms.filter((t) => !t.is_custom)
  const custom = terms.filter((t) => t.is_custom)

  return (
    <div className="flex flex-col">
      <p className="sticky top-0 z-10 border-b border-line bg-surface-card px-4 py-2 text-body-sm tabular-nums text-content-secondary">
        {terms.length} terms · {needsReview} need review
      </p>
      {needsReview / terms.length > 0.5 ? (
        <div className="px-4 pt-3">
          <Alert tone="warning">
            Most terms are low confidence — this may not be a standard {contractType}. Verify carefully.
          </Alert>
        </div>
      ) : null}
      <ul aria-label="Key terms">
        {standard.map((t) => (
          <KeyTermRow key={t.id} term={t} saving={pendingIds.has(t.id)} onNavigate={onNavigate} onSave={onSave} />
        ))}
      </ul>
      {custom.length > 0 ? (
        <>
          <h3 className="px-4 pb-1 pt-4 text-body-sm font-medium text-content-secondary">Custom terms</h3>
          <ul aria-label="Custom terms">
            {custom.map((t) => (
              <KeyTermRow key={t.id} term={t} saving={pendingIds.has(t.id)} onNavigate={onNavigate} onSave={onSave} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
