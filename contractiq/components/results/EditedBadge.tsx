'use client'

import { Badge } from '@/components/ui/Badge'
import { Tooltip } from '@/components/ui/Tooltip'

export function EditedBadge({ originalValue }: { originalValue: string | null }) {
  const text = `Original AI value: ${originalValue ?? 'Not found'}`
  return (
    <Tooltip content={text}>
      <span tabIndex={0} aria-label={`Edited. ${text}`} className="inline-flex rounded-badge">
        <Badge tone="brand">Edited</Badge>
      </span>
    </Tooltip>
  )
}
