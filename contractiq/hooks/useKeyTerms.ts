'use client'

import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { apiFetch, ClientApiError } from '@/lib/utils/api-client'
import { friendlyMessage } from '@/lib/utils/error-messages'
import type { KeyTerm } from '@/types/domain'

export function useKeyTerms(initial: KeyTerm[], opts: { onNotFound?: () => void } = {}) {
  const { show } = useToast()
  const [terms, setTerms] = useState<KeyTerm[]>(initial)
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set())
  const { onNotFound } = opts

  useEffect(() => setTerms(initial), [initial])

  const updateValue = useCallback(
    async (id: string, value: string): Promise<boolean> => {
      const previous = terms.find((t) => t.id === id)
      if (!previous) return false
      setTerms((list) => list.map((t) => (t.id === id ? { ...t, value, is_edited: true } : t)))
      setPendingIds((s) => new Set(s).add(id))
      try {
        const res = await apiFetch<{ key_term: KeyTerm }>(`/api/key-terms/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ value }),
        })
        setTerms((list) => list.map((t) => (t.id === id ? res.key_term : t)))
        return true
      } catch (err) {
        setTerms((list) => list.map((t) => (t.id === id ? previous : t)))
        const code = err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'
        if (code === 'NOT_FOUND' && onNotFound) {
          onNotFound()
          return false
        }
        show({
          tone: 'danger',
          message:
            code === 'INTERNAL_ERROR' || code === 'NETWORK_ERROR'
              ? "Couldn't save your edit. Try again."
              : friendlyMessage(code, err instanceof Error ? err.message : undefined),
        })
        return false
      } finally {
        setPendingIds((s) => {
          const next = new Set(s)
          next.delete(id)
          return next
        })
      }
    },
    [terms, show, onNotFound],
  )

  return { terms, pendingIds, updateValue }
}
