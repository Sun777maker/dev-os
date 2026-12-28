'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { useToast } from '@/components/ui/Toast'
import { Spinner } from '@/components/ui/Spinner'
import { apiFetch, errorMessageOf } from '@/lib/utils/api-client'

function initials(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)
  return (letters || '?').toUpperCase()
}

export function UserMenu({ email }: { email: string }) {
  const router = useRouter()
  const { show } = useToast()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const itemRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    itemRef.current?.focus()
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function signOut() {
    setSigningOut(true)
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
      router.replace('/login')
      router.refresh()
    } catch (err) {
      show({ tone: 'danger', message: errorMessageOf(err) })
      setSigningOut(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-subtle text-body-sm font-medium text-brand transition-colors duration-fast hover:bg-brand hover:text-content-inverse"
      >
        {initials(email)}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-40 mt-2 w-64 rounded-card border border-line bg-surface-card p-1 shadow-md"
        >
          <p className="truncate px-3 py-2 text-body-sm text-content-secondary" title={email}>
            {email}
          </p>
          <div className="my-1 h-px bg-line" />
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            onClick={signOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 rounded-button px-3 py-2 text-left text-body-sm text-content-primary transition-colors duration-fast hover:bg-surface-subtle disabled:text-content-disabled"
          >
            {signingOut ? <Spinner /> : <LogOut size={16} strokeWidth={1.75} aria-hidden />}
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}
