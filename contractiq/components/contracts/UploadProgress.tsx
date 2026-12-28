'use client'

import { FileText } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { formatBytes } from '@/lib/utils/format'
import type { UploadState } from '@/hooks/useUpload'

export function UploadProgress({
  file,
  state,
  error,
  onRetry,
  onChooseAnother,
}: {
  file: File
  state: UploadState
  error?: { code: string; message: string }
  onRetry: () => void
  onChooseAnother: () => void
}) {
  const label = state === 'uploading' ? 'Uploading…' : state === 'extracting' ? 'Extracting text…' : null
  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-surface-subtle text-content-secondary">
          <FileText size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-lg text-content-primary" title={file.name}>
            {file.name}
          </p>
          <p className="text-body-sm tabular-nums text-content-secondary">PDF · {formatBytes(file.size)}</p>
        </div>
      </div>
      {label ? (
        <div className="flex flex-col gap-2">
          <div className="relative h-1 overflow-hidden rounded-badge bg-brand-subtle" aria-hidden>
            <div className="absolute inset-y-0 w-1/3 animate-indeterminate rounded-badge bg-brand" />
          </div>
          <p className="text-body-sm text-content-secondary" aria-live="polite">
            {label}
          </p>
        </div>
      ) : null}
      {state === 'error' && error ? (
        <Alert
          tone="danger"
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button size="sm" onClick={onRetry}>
                Try again
              </Button>
              <Button size="sm" variant="secondary" onClick={onChooseAnother}>
                Choose a different file
              </Button>
            </div>
          }
        >
          {error.message}
        </Alert>
      ) : null}
    </Card>
  )
}
