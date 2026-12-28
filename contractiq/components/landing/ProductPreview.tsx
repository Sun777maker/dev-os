import { AlertTriangle, FileSearch } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'

const ROWS = [
  { name: 'Governing Law', value: 'State of Delaware', page: 3, score: 95, tone: 'success' as const },
  { name: 'Liability Cap', value: '12 months of fees', page: 6, score: 88, tone: 'success' as const },
  { name: 'Non-Solicitation', value: null, page: null, score: 12, tone: 'danger' as const },
]

export function ProductPreview() {
  return (
    <figure className="flex flex-col gap-2">
      <Card className="overflow-hidden shadow-md" aria-label="Example of extracted key terms">
        <div className="flex items-center justify-between border-b border-line bg-surface-subtle px-4 py-2">
          <span className="text-body-sm font-medium text-content-primary">Key Terms</span>
          <Badge tone="neutral">Example</Badge>
        </div>
        <ul>
          {ROWS.map((r) => (
            <li key={r.name} className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-body-lg text-content-primary">{r.name}</span>
                {r.tone === 'danger' ? (
                  <AlertTriangle size={16} strokeWidth={1.75} className="text-danger" aria-label="Low confidence" />
                ) : null}
                <Badge tone={r.tone} className="tabular-nums">
                  {r.score}%
                </Badge>
              </div>
              <span className={r.value ? 'text-body-lg text-content-primary' : 'text-body-lg italic text-content-secondary'}>
                {r.value ?? 'Not found in document'}
              </span>
              <span className="inline-flex items-center gap-1 text-body-sm font-medium text-brand">
                {r.page ? (
                  <>
                    <FileSearch size={16} strokeWidth={1.75} aria-hidden />
                    p. {r.page}
                  </>
                ) : (
                  <span className="text-content-secondary">—</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <figcaption className="text-center text-body-sm text-content-secondary">Illustrative example</figcaption>
    </figure>
  )
}
