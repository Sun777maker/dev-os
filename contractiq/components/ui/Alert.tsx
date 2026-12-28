import type { ReactNode } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export type AlertTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger'

const TONES: Record<AlertTone, { box: string; icon: string; Icon: typeof Info }> = {
  neutral: { box: 'border-line bg-surface-subtle text-content-primary', icon: 'text-content-secondary', Icon: Info },
  brand: { box: 'border-brand bg-brand-subtle text-content-primary', icon: 'text-brand', Icon: Info },
  success: { box: 'border-success bg-success-subtle text-success-text', icon: 'text-success', Icon: CheckCircle2 },
  warning: { box: 'border-warning bg-warning-subtle text-warning-text', icon: 'text-warning', Icon: AlertTriangle },
  danger: { box: 'border-danger bg-danger-subtle text-danger', icon: 'text-danger', Icon: AlertCircle },
}

export function Alert({
  tone = 'neutral',
  title,
  children,
  action,
  className,
}: {
  tone?: AlertTone
  title?: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  const t = TONES[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-card border p-4', t.box, className)}
    >
      <t.Icon size={20} strokeWidth={1.75} aria-hidden className={cn('shrink-0', t.icon)} />
      <div className="min-w-0 flex-1 text-body-sm">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-1')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
