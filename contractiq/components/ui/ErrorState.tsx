'use client'

import { RotateCw } from 'lucide-react'
import { Alert } from './Alert'
import { Button } from './Button'

export function ErrorState({
  title,
  message,
  onRetry,
  className,
}: {
  title: string
  message: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <Alert
      tone="danger"
      title={title}
      className={className}
      action={
        onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry} icon={<RotateCw size={16} strokeWidth={1.75} aria-hidden />}>
            Retry
          </Button>
        ) : undefined
      }
    >
      {message}
    </Alert>
  )
}
