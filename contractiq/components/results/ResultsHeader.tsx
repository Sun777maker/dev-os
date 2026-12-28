'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, MoreHorizontal, RefreshCw, Trash2 } from 'lucide-react'
import { DeleteContractDialog } from '@/components/dashboard/DeleteContractDialog'
import { StatusBadge } from '@/components/dashboard/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import type { ContractDetail, ContractStatus, Feedback } from '@/types/domain'
import { ExportButton } from './ExportButton'
import { FeedbackControl } from './FeedbackControl'

export function ResultsHeader({
  contract,
  status,
  feedback,
  rerunDisabled,
  onReRun,
  onDeleted,
}: {
  contract: ContractDetail
  status: ContractStatus
  feedback: Feedback | null
  rerunDisabled: boolean
  onReRun: () => void
  onDeleted: () => void
}) {
  const completed = status === 'completed'
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function onPointer(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const deleteTarget = { id: contract.id, name: contract.name }

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-line bg-surface-card px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Link
          href="/dashboard"
          className="inline-flex shrink-0 items-center gap-1 rounded-button px-1 text-body-sm text-content-secondary transition-colors duration-fast hover:text-content-primary"
        >
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          Contracts
        </Link>
        <span aria-hidden className="text-content-disabled">
          /
        </span>
        <h1 className="min-w-0 truncate text-body-lg font-semibold text-content-primary" title={contract.name}>
          {contract.name}
        </h1>
        <Badge tone="neutral" className="shrink-0">
          {contract.contract_type}
        </Badge>
        <span className="hidden shrink-0 sm:inline-flex">
          <StatusBadge status={status} />
        </span>
      </div>

      <div className="hidden items-center gap-2 md:flex">
        {completed ? (
          <>
            <FeedbackControl contractId={contract.id} initial={feedback} />
            <ExportButton contractId={contract.id} />
          </>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          onClick={onReRun}
          disabled={rerunDisabled}
          icon={<RefreshCw size={16} strokeWidth={1.75} aria-hidden />}
        >
          Re-run analysis
        </Button>
        <DeleteContractDialog
          contract={deleteTarget}
          onDeleted={onDeleted}
          trigger={(open) => (
            <Button
              variant="ghost"
              size="sm"
              onClick={open}
              className="text-danger hover:bg-danger-subtle hover:text-danger"
              icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden />}
            >
              Delete
            </Button>
          )}
        />
      </div>

      <div className="flex items-center gap-1 md:hidden">
        {completed ? <FeedbackControl contractId={contract.id} initial={feedback} /> : null}
        <DeleteContractDialog
          contract={deleteTarget}
          onDeleted={onDeleted}
          trigger={(openDelete) => (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="flex h-11 w-11 items-center justify-center rounded-button text-content-secondary transition-colors duration-fast hover:bg-surface-subtle hover:text-content-primary"
              >
                <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden />
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1 flex w-52 flex-col gap-1 rounded-card border border-line bg-surface-card p-1 shadow-md"
                >
                  {completed ? <ExportButton contractId={contract.id} className="w-full justify-start" /> : null}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={rerunDisabled}
                    onClick={() => {
                      setMenuOpen(false)
                      onReRun()
                    }}
                    className="flex h-11 w-full items-center gap-2 rounded-button px-3 text-left text-body-sm text-content-primary hover:bg-surface-subtle disabled:text-content-disabled"
                  >
                    <RefreshCw size={16} strokeWidth={1.75} aria-hidden />
                    Re-run analysis
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      openDelete()
                    }}
                    className="flex h-11 w-full items-center gap-2 rounded-button px-3 text-left text-body-sm text-danger hover:bg-danger-subtle"
                  >
                    <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                    Delete
                  </button>
                </div>
              ) : null}
            </div>
          )}
        />
      </div>
    </div>
  )
}
