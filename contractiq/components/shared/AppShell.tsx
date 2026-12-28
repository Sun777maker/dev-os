import type { ReactNode } from 'react'
import { TopNav } from './TopNav'

export function AppShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-page">
      <a
        href="#main"
        className="sr-only z-50 rounded-button bg-surface-card px-4 py-2 text-body-sm text-content-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:shadow-md"
      >
        Skip to content
      </a>
      <TopNav email={email} />
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  )
}
