import Link from 'next/link'
import { FileX } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'

export default function ContractNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <EmptyState
        icon={FileX}
        title="Contract not found"
        description="It may have been deleted."
        action={
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-button bg-brand px-4 text-body-sm font-medium text-content-inverse shadow-xs transition-colors duration-fast hover:bg-brand-hover"
          >
            Back to dashboard
          </Link>
        }
      />
    </div>
  )
}
