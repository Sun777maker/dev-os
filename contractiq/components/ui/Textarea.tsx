'use client'

import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils/cn'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  error?: string
  hint?: string
  hideLabel?: boolean
  autoGrow?: boolean
  maxRows?: number
}

const LINE_HEIGHT_PX = 24

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, hideLabel, autoGrow = false, maxRows = 6, className, id, value, rows = 1, ...props },
  ref,
) {
  const generated = useId()
  const inputId = id ?? generated
  const innerRef = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement)

  const resize = useCallback(() => {
    const el = innerRef.current
    if (!el || !autoGrow) return
    el.style.height = 'auto'
    const max = maxRows * LINE_HEIGHT_PX + 18
    el.style.height = `${Math.min(el.scrollHeight, max)}px`
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden'
  }, [autoGrow, maxRows])

  useEffect(() => {
    resize()
  }, [value, resize])

  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={cn('text-body-sm text-content-secondary', hideLabel && 'sr-only')}>
        {label}
      </label>
      <textarea
        ref={innerRef}
        id={inputId}
        rows={rows}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'w-full resize-none rounded-input border border-line-strong bg-surface-card px-3 py-2 text-body-lg text-content-primary',
          'placeholder:text-content-disabled transition-colors duration-fast hover:border-content-disabled focus:border-brand',
          'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-content-disabled',
          error && 'border-danger hover:border-danger',
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-body-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-body-sm text-content-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
