import { Badge } from '@/components/ui/Badge'
import { Spinner } from '@/components/ui/Spinner'
import type { ContractStatus } from '@/types/domain'

export function StatusBadge({ status }: { status: ContractStatus }) {
  switch (status) {
    case 'uploaded':
      return <Badge tone="neutral">Uploaded — not analysed</Badge>
    case 'processing':
      return (
        <Badge tone="brand" icon={<Spinner size={12} />}>
          Analysing
        </Badge>
      )
    case 'completed':
      return <Badge tone="success">Completed</Badge>
    case 'error':
      return <Badge tone="danger">Error — retry</Badge>
  }
}
