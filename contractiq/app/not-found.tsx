import Link from 'next/link'
import { FileQuestion } from 'lucide-react'

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-page px-4">
      <div className="flex max-w-sm flex-col items-center gap-2 text-center">
        <FileQuestion size={24} strokeWidth={1.75} aria-hidden className="text-content-secondary" />
        <h1 className="text-h5 text-content-primary">Page not found</h1>
        <p className="text-body-sm text-content-secondary">
          This page doesn&apos;t exist, or the contract was deleted.
        </p>
        <Link
          href="/dashboard"
          className="mt-2 inline-flex h-10 items-center rounded-button bg-brand px-4 text-body-sm font-medium text-content-inverse transition-colors duration-fast hover:bg-brand-hover"
        >
          Go to dashboard
        </Link>
      </div>
    </main>
  )
}
