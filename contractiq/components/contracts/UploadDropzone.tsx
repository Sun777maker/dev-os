'use client'

import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Upload } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

const MAX_BYTES = 10_485_760
const BLOCKED = /\.(exe|js|mjs|cjs|php|zip|sh|bat|cmd|py|rb|ps1)(\.|$)/i

export function validatePdfFile(files: FileList | File[]): string | null {
  const list = Array.from(files)
  if (list.length > 1) return 'Upload one PDF at a time.'
  const file = list[0]
  if (!file) return null
  const isPdf = /\.pdf$/i.test(file.name) && (file.type === 'application/pdf' || file.type === '')
  if (!isPdf || BLOCKED.test(file.name)) return 'Only PDF files are supported.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_BYTES) return 'Files are limited to 10 MB.'
  return null
}

export function UploadDropzone({ disabled, onFile }: { disabled: boolean; onFile: (file: File) => void }) {
  const inputId = useId()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function accept(files: FileList | null) {
    if (!files || files.length === 0) return
    const problem = validatePdfFile(files)
    setError(problem)
    if (!problem) onFile(files[0])
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    accept(e.target.files)
    e.target.value = ''
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setDragging(false)
    if (disabled) return
    accept(e.dataTransfer.files)
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-3 rounded-card border-2 border-dashed p-12 text-center transition-colors duration-fast',
          'focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2',
          disabled
            ? 'cursor-not-allowed border-line bg-surface-subtle opacity-70'
            : dragging
              ? 'cursor-copy border-brand bg-brand-subtle'
              : 'cursor-pointer border-line-strong bg-surface-subtle hover:border-brand',
        )}
      >
        <Upload size={24} strokeWidth={1.75} aria-hidden className={dragging ? 'text-brand' : 'text-content-secondary'} />
        <span className="text-body-lg text-content-primary">{dragging ? 'Drop to upload' : 'Upload a contract'}</span>
        <span className="text-body-sm text-content-secondary">
          {disabled ? 'Choose a contract type first' : 'Drag a PDF here or browse'}
        </span>
        <span
          aria-hidden
          className={cn(
            'inline-flex h-10 items-center rounded-button px-4 text-body-sm font-medium shadow-xs transition-colors duration-fast',
            disabled ? 'bg-surface-card text-content-disabled' : 'bg-brand text-content-inverse hover:bg-brand-hover',
          )}
        >
          Choose PDF
        </span>
        <span className="text-body-sm text-content-secondary">PDF with selectable text · max 10 MB · max 20 pages</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={disabled}
          onChange={onChange}
          aria-describedby={error ? errorId : undefined}
          aria-label="Choose PDF"
        />
      </label>
      {error ? (
        <p id={errorId} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
