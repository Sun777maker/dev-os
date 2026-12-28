'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch, ClientApiError } from '@/lib/utils/api-client'
import { friendlyMessage } from '@/lib/utils/error-messages'
import type { ContractDetail } from '@/types/domain'

export type ProcessState = 'idle' | 'processing' | 'done' | 'error'
export interface ProcessError {
  code: string
  message: string
  retryAfterSeconds?: number
}

const POLL_INTERVAL_MS = 3000
const POLL_TIMEOUT_MS = 2 * 60_000

export function useProcessContract(contractId: string, opts: { onDone?: 'navigate' | 'refresh' } = {}) {
  const router = useRouter()
  const onDone = opts.onDone ?? 'navigate'
  const [state, setState] = useState<ProcessState>('idle')
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [error, setError] = useState<ProcessError | undefined>()
  const running = useRef(false)
  const pollTimer = useRef<number | undefined>()

  useEffect(() => () => window.clearTimeout(pollTimer.current), [])

  const finish = useCallback(() => {
    setStep(3)
    setState('done')
    if (onDone === 'navigate') router.push(`/contracts/${contractId}`)
    else router.refresh()
  }, [contractId, onDone, router])

  const fail = useCallback((err: unknown) => {
    const e =
      err instanceof ClientApiError
        ? { code: err.code, message: err.message, retryAfterSeconds: err.retryAfterSeconds }
        : { code: 'INTERNAL_ERROR', message: friendlyMessage('INTERNAL_ERROR') }
    setError(e)
    setState('error')
  }, [])

  const poll = useCallback(() => {
    setState('processing')
    setStep(2)
    const startedAt = Date.now()
    const tick = async () => {
      try {
        const res = await apiFetch<{ contract: ContractDetail }>(`/api/contracts/${contractId}`)
        if (res.contract.status === 'completed') return finish()
        if (res.contract.status === 'error') {
          const code = res.contract.error_message ?? 'AI_UNAVAILABLE'
          return fail(new ClientApiError(code, friendlyMessage(code), 500))
        }
      } catch (err) {
        if (err instanceof ClientApiError && err.status === 404) return fail(err)
      }
      if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
        return fail(new ClientApiError('AI_UNAVAILABLE', friendlyMessage('AI_UNAVAILABLE'), 504))
      }
      pollTimer.current = window.setTimeout(tick, POLL_INTERVAL_MS)
    }
    pollTimer.current = window.setTimeout(tick, POLL_INTERVAL_MS)
  }, [contractId, fail, finish])

  const run = useCallback(
    async (customTerms: string[]) => {
      if (running.current) return
      running.current = true
      setError(undefined)
      setState('processing')
      setStep(2)
      try {
        await apiFetch(`/api/contracts/${contractId}/process`, {
          method: 'POST',
          body: JSON.stringify({ custom_terms: customTerms }),
        })
        finish()
      } catch (err) {
        if (err instanceof ClientApiError && err.code === 'ALREADY_PROCESSING') poll()
        else fail(err)
      } finally {
        running.current = false
      }
    },
    [contractId, fail, finish, poll],
  )

  return { state, step, error, run, poll }
}
