import Link from 'next/link'
import { cn } from '@/lib/utils/cn'

const base =
  'inline-flex items-center justify-center rounded-button font-medium transition-colors duration-fast'
const primary = 'bg-brand text-content-inverse shadow-xs hover:bg-brand-hover active:bg-brand-active'
const ghost = 'text-content-primary hover:bg-surface-subtle'

export function CtaLinks({ signedIn, size = 'md', className }: { signedIn: boolean; size?: 'md' | 'lg'; className?: string }) {
  const sizing = size === 'lg' ? 'h-11 px-5 text-body-lg w-full sm:w-auto' : 'h-10 px-4 text-body-sm'
  if (signedIn) {
    return (
      <div className={cn('flex', className)}>
        <Link href="/dashboard" className={cn(base, primary, sizing)}>
          Go to dashboard
        </Link>
      </div>
    )
  }
  return (
    <div className={cn('flex gap-2', size === 'lg' && 'flex-col sm:flex-row', className)}>
      <Link href="/login" className={cn(base, size === 'lg' ? 'border border-line bg-surface-card hover:bg-surface-subtle text-content-primary' : ghost, sizing)}>
        Sign In
      </Link>
      <Link href="/signup" className={cn(base, primary, sizing)}>
        Get Started Free
      </Link>
    </div>
  )
}
