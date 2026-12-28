import Link from 'next/link'
import { cn } from '@/lib/utils/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('h-6 w-6', className)}>
      <rect width="24" height="24" rx="6" className="fill-brand" />
      <path d="M7 6.5h6.5L17 10v7.5H7z" className="fill-surface-card" />
      <path d="M13.5 6.5V10H17" className="fill-brand-subtle" />
      <path d="M9.5 13h5M9.5 15.5h3.5" strokeWidth="1.5" strokeLinecap="round" className="stroke-brand" />
    </svg>
  )
}

export function Logo({ href = '/', className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn('inline-flex items-center gap-2 rounded-button text-body-lg font-semibold text-content-primary', className)}
    >
      <LogoMark />
      <span>ContractIQ</span>
    </Link>
  )
}
