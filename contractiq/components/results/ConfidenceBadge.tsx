import { Badge } from '@/components/ui/Badge'
import { confidenceBand, confidencePercent } from '@/lib/utils/format'

const TONE = { high: 'success', medium: 'warning', low: 'danger' } as const

export function ConfidenceBadge({ score }: { score: number }) {
  const band = confidenceBand(score)
  const p = confidencePercent(score)
  return (
    <span aria-label={`Confidence ${p} percent, ${band}`} role="img" className="inline-flex">
      <Badge tone={TONE[band]} className="tabular-nums">
        <span aria-hidden>{p}%</span>
      </Badge>
    </span>
  )
}
