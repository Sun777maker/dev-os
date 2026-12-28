'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Textarea'

const MAX = 2000
const COUNTER_FROM = 1800

export function InlineEditor({
  initialValue,
  saving,
  onSave,
  onCancel,
}: {
  initialValue: string
  saving: boolean
  onSave: (value: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initialValue)
  const trimmed = value.trim()
  const canSave = trimmed.length > 0 && trimmed !== initialValue.trim() && trimmed.length <= MAX && !saving

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        label="Edit value"
        hideLabel
        aria-label="Edit value"
        autoFocus
        autoGrow
        maxRows={8}
        rows={2}
        value={value}
        maxLength={MAX}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            if (canSave) onSave(trimmed)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onCancel()
          }
        }}
        className="border-brand ring-2 ring-brand-subtle"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm tabular-nums text-content-secondary" aria-live="polite">
          {value.length > COUNTER_FROM ? `${value.length.toLocaleString('en-US')} / ${MAX.toLocaleString('en-US')}` : ''}
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={() => onSave(trimmed)} disabled={!canSave} loading={saving}>
            Save
          </Button>
        </div>
      </div>
    </div>
  )
}
