'use client'

import { useCallback, useRef, useState } from 'react'
import { apiFetch, ClientApiError } from '@/lib/utils/api-client'
import { friendlyMessage } from '@/lib/utils/error-messages'
import type { ChatMessage } from '@/types/domain'

export type ChatUiMessage = ChatMessage & { failed?: boolean }
export type ChatStatus = 'idle' | 'sending' | 'error'

export function useChat(contractId: string, initialMessages: ChatMessage[], opts: { onNotFound?: () => void } = {}) {
  const [messages, setMessages] = useState<ChatUiMessage[]>(initialMessages)
  const [status, setStatus] = useState<ChatStatus>('idle')
  const [error, setError] = useState<{ code: string; message: string } | undefined>()
  const [draft, setDraft] = useState('')
  const lastText = useRef<string | null>(null)
  const sending = useRef(false)
  const { onNotFound } = opts

  const post = useCallback(
    async (text: string, tempId: string) => {
      sending.current = true
      setStatus('sending')
      setError(undefined)
      try {
        const res = await apiFetch<{ user_message: ChatMessage; assistant_message: ChatMessage }>(
          `/api/contracts/${contractId}/chat`,
          { method: 'POST', body: JSON.stringify({ message: text }) },
        )
        setMessages((list) => [...list.filter((m) => m.id !== tempId), res.user_message, res.assistant_message])
        lastText.current = null
        setStatus('idle')
      } catch (err) {
        const code = err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'
        const message = err instanceof ClientApiError ? err.message : friendlyMessage('INTERNAL_ERROR')
        if (code === 'NOT_FOUND' && onNotFound) {
          onNotFound()
          return
        }
        if (code === 'PROMPT_INJECTION' || code === 'VALIDATION_ERROR') {
          // Nothing was stored: drop the optimistic message and give the text back.
          setMessages((list) => list.filter((m) => m.id !== tempId))
          setDraft(text)
          lastText.current = null
        } else {
          setMessages((list) => list.map((m) => (m.id === tempId ? { ...m, failed: true } : m)))
        }
        setError({ code, message })
        setStatus('error')
      } finally {
        sending.current = false
      }
    },
    [contractId, onNotFound],
  )

  const send = useCallback(
    async (text?: string) => {
      if (sending.current) return
      const value = (text ?? draft).trim()
      if (!value) return
      // A new question discards any failed one still on screen.
      setMessages((list) => list.filter((m) => !m.failed))
      const tempId = `temp-${Date.now()}`
      setMessages((list) => [
        ...list,
        { id: tempId, role: 'user', content: value, cited_pages: [], created_at: new Date().toISOString() },
      ])
      if (text === undefined) setDraft('')
      lastText.current = value
      await post(value, tempId)
    },
    [draft, post],
  )

  const retry = useCallback(async () => {
    if (sending.current || !lastText.current) return
    const failed = messages.find((m) => m.failed)
    const tempId = failed?.id ?? `temp-${Date.now()}`
    if (failed) setMessages((list) => list.map((m) => (m.id === tempId ? { ...m, failed: false } : m)))
    await post(lastText.current, tempId)
  }, [messages, post])

  return { messages, status, error, draft, setDraft, send, retry, canRetry: lastText.current !== null }
}
