'use client'

import { useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { normaliseTermName } from '@/lib/ai/prompts/term-library'
import { customTermSchema } from '@/lib/utils/validation'

export const MAX_CUSTOM_TERMS = 5

export function CustomTermInput({
  existing,
  standard,
  disabled,
  onAdd,
  onClose,
}: {
  existing: string[]
  standard: string[]
  disabled: boolean
  onAdd: (term: string) => void
  onClose: () => void
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | undefined>()
  const atLimit = existing.length >= MAX_CUSTOM_TERMS

  function submit() {
    if (atLimit || disabled) return
    const parsed = customTermSchema.safeParse(value)
    if (!parsed.success) {
      setError('Use 2–60 characters')
      return
    }
    const key = normaliseTermName(parsed.data)
    if (existing.some((t) => normaliseTermName(t) === key)) {
      setError('Already added')
      return
    }
    if (standard.some((t) => normaliseTermName(t) === key)) {
      setError('Already included')
      return
    }
    onAdd(parsed.data)
    setValue('')
    setError(undefined)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div className="flex items-start gap-2">
      <div className="flex-1">
        <Input
          label="Custom term"
          placeholder="e.g. Auto-renewal"
          value={value}
          autoFocus
          maxLength={80}
          disabled={disabled || atLimit}
          onChange={(e) => {
            setValue(e.target.value)
            if (error) setError(undefined)
          }}
          onKeyDown={onKeyDown}
          error={error}
          hint={atLimit ? 'Up to 5 custom terms' : undefined}
        />
      </div>
      <Button variant="secondary" size="sm" className="mt-[1.375rem] h-10" onClick={submit} disabled={disabled || atLimit}>
        Add
      </Button>
    </div>
  )
}
