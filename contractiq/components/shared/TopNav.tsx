import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

export function TopNav({ email }: { email: string }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface-card px-4 md:px-6">
      <Logo href="/dashboard" />
      <nav aria-label="Account" className="flex items-center gap-3">
        <Link
          href="/contracts/new"
          aria-label="Review a Contract"
          className="inline-flex h-8 items-center gap-2 rounded-button bg-brand px-3 text-body-sm font-medium text-content-inverse shadow-xs transition-colors duration-fast hover:bg-brand-hover active:bg-brand-active"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Review a Contract</span>
        </Link>
        <UserMenu email={email} />
      </nav>
    </header>
  )
}
