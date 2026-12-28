'use client'

import { ErrorState } from '@/components/ui/ErrorState'

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
      <ErrorState title="Couldn't load your contracts" message="Something went wrong. Try again." onRetry={reset} />
    </div>
  )
}
