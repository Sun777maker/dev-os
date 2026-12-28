import type { ElementType, ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export function Card({
  as: Component = 'div',
  className,
  children,
}: {
  as?: ElementType
  className?: string
  children: ReactNode
}) {
  return <Component className={cn('rounded-card border border-line bg-surface-card', className)}>{children}</Component>
}
