import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-12 text-center', className)}>
      <Icon size={24} strokeWidth={1.75} aria-hidden className="text-content-secondary" />
      <p className="text-body-lg text-content-primary">{title}</p>
      <div className="max-w-sm text-body-sm text-content-secondary">{description}</div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
