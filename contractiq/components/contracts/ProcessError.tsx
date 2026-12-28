'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { friendlyMessage } from '@/lib/utils/error-messages'
import type { ProcessError as ProcessErrorType } from '@/hooks/useProcessContract'

export function ProcessError({ error, onRetry }: { error: ProcessErrorType; onRetry: () => void }) {
  const [wait, setWait] = useState(error.code === 'RATE_LIMITED' ? error.retryAfterSeconds ?? 60 : 0)

  useEffect(() => {
    setWait(error.code === 'RATE_LIMITED' ? error.retryAfterSeconds ?? 60 : 0)
  }, [error])

  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  const backLink = (
    <Link
      href="/dashboard"
      className="inline-flex h-8 items-center rounded-button border border-line bg-surface-card px-3 text-body-sm font-medium text-content-primary transition-colors duration-fast hover:bg-surface-subtle"
    >
      Back to dashboard
    </Link>
  )

  if (error.code === 'USAGE_LIMIT_REACHED') {
    return (
      <Alert tone="warning" title="Analysis limit reached" action={backLink}>
        {error.message}
      </Alert>
    )
  }

  const minutes = Math.floor(wait / 60)
  const seconds = String(wait % 60).padStart(2, '0')

  return (
    <Alert
      tone="danger"
      title="Analysis didn't finish"
      action={
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="sm" onClick={onRetry} disabled={wait > 0}>
            {wait > 0 ? `Try again in ${minutes}:${seconds}` : 'Try again'}
          </Button>
          {backLink}
        </div>
      }
    >
      {error.code === 'RATE_LIMITED' ? error.message : friendlyMessage(error.code, error.message)}
    </Alert>
  )
}
