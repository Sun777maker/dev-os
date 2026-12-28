'use client'

import { AlertTriangle } from 'lucide-react'
import { Tooltip } from '@/components/ui/Tooltip'

export const LOW_CONFIDENCE_TEXT = 'Low confidence — we recommend verifying this in the document directly.'

export function LowConfidenceWarning() {
  return (
    <Tooltip content={LOW_CONFIDENCE_TEXT}>
      <span
        tabIndex={0}
        role="img"
        aria-label={LOW_CONFIDENCE_TEXT}
        className="inline-flex h-6 w-6 items-center justify-center rounded-badge text-danger"
      >
        <AlertTriangle size={16} strokeWidth={1.75} aria-hidden />
      </span>
    </Tooltip>
  )
}
