'use client'

import { useEffect, useRef } from 'react'
import { ProcessError } from '@/components/contracts/ProcessError'
import { ProcessingProgress } from '@/components/contracts/ProcessingProgress'
import type { useProcessContract } from '@/hooks/useProcessContract'

/** Side-panel body while a contract is processing, failed or being re-run. */
export function ProcessingState({
  processing,
  pollOnMount,
}: {
  processing: ReturnType<typeof useProcessContract>
  pollOnMount: boolean
}) {
  const started = useRef(false)
  const { poll } = processing

  useEffect(() => {
    if (pollOnMount && !started.current) {
      started.current = true
      poll()
    }
  }, [pollOnMount, poll])

  if (processing.state === 'error' && processing.error) {
    return (
      <div className="p-4">
        <ProcessError error={processing.error} onRetry={() => void processing.run([])} />
      </div>
    )
  }
  return (
    <div className="p-4">
      <ProcessingProgress step={processing.step === 1 ? 2 : processing.step} />
    </div>
  )
}
