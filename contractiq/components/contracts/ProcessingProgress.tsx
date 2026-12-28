import { CheckCircle2, Circle } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils/cn'

const STEPS = ['Text extracted', 'Analysing with AI…', 'Compiling results'] as const

export function ProcessingProgress({ step, className }: { step: 1 | 2 | 3; className?: string }) {
  return (
    <Card className={cn('p-6', className)}>
      <h2 className="text-body-lg font-semibold text-content-primary">Analysing your contract</h2>
      <ol className="mt-4 flex flex-col gap-3" aria-live="polite">
        {STEPS.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3
          const done = n === 1 || n < step
          const active = n === step && n !== 1
          return (
            <li key={label} className="flex items-start gap-3">
              {done ? (
                <CheckCircle2 size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-success" />
              ) : active ? (
                <Spinner size={20} className="shrink-0 text-brand" />
              ) : (
                <Circle size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-content-disabled" />
              )}
              <div className="flex flex-col">
                <span className={cn('text-body-lg', done || active ? 'text-content-primary' : 'text-content-secondary')}>
                  {label}
                  <span className="sr-only">{done ? ' (done)' : active ? ' (in progress)' : ' (pending)'}</span>
                </span>
                {n === 2 && active ? (
                  <span className="text-body-sm text-content-secondary">This usually takes under 30 seconds.</span>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
