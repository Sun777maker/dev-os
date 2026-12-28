'use client'

import Link from 'next/link'
import { ErrorState } from '@/components/ui/ErrorState'

export default function ContractError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 py-12">
      <ErrorState title="Couldn't load this contract" message="Something went wrong. Try again." onRetry={reset} />
      <Link href="/dashboard" className="text-body-sm font-medium text-brand hover:underline">
        Back to dashboard
      </Link>
    </div>
  )
}
