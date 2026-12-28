import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} strokeWidth={1.75} aria-hidden className={cn('animate-spin', className)} />
}
