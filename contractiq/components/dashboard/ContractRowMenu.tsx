'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ExternalLink, MoreHorizontal, Trash2 } from 'lucide-react'
import { DeleteContractDialog } from './DeleteContractDialog'

export function ContractRowMenu({ contract, href }: { contract: { id: string; name: string }; href: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <DeleteContractDialog
      contract={contract}
      onDeleted={() => router.refresh()}
      trigger={(openDialog) => (
        <div
          ref={rootRef}
          className="relative"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label={`Actions for ${contract.name}`}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex h-8 w-8 items-center justify-center rounded-button text-content-secondary transition-colors duration-fast hover:bg-surface-card hover:text-content-primary"
          >
            <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden />
          </button>
          {open ? (
            <div
              role="menu"
              className="absolute right-0 top-full z-20 mt-1 w-40 rounded-card border border-line bg-surface-card p-1 shadow-md"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => router.push(href)}
                className="flex w-full items-center gap-2 rounded-button px-3 py-2 text-left text-body-sm text-content-primary hover:bg-surface-subtle"
              >
                <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
                Open
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  openDialog()
                }}
                className="flex w-full items-center gap-2 rounded-button px-3 py-2 text-left text-body-sm text-danger hover:bg-danger-subtle"
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                Delete
              </button>
            </div>
          ) : null}
        </div>
      )}
    />
  )
}
