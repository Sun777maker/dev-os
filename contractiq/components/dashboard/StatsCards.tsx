import { Card } from '@/components/ui/Card'
import type { DashboardStats } from '@/types/domain'

export function StatsCards({ stats }: { stats: DashboardStats }) {
  const items = [
    { label: 'Total reviewed', value: stats.total },
    { label: 'NDAs', value: stats.by_type.NDA },
    { label: 'MSAs', value: stats.by_type.MSA },
  ]
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {items.map((item) => (
        <Card key={item.label} className="flex flex-col gap-1 p-6">
          <dt className="text-body-sm text-content-secondary">{item.label}</dt>
          <dd className="text-h4 tabular-nums text-content-primary">{item.value}</dd>
        </Card>
      ))}
    </dl>
  )
}
