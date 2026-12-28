'use client'

import { useState, type ReactElement } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { apiFetch, errorMessageOf } from '@/lib/utils/api-client'

export function DeleteContractDialog({
  contract,
  trigger,
  onDeleted,
}: {
  contract: { id: string; name: string }
  trigger: (open: () => void) => ReactElement
  onDeleted: () => void
}) {
  const { show } = useToast()
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function confirm() {
    if (deleting) return
    setDeleting(true)
    try {
      await apiFetch(`/api/contracts/${contract.id}`, { method: 'DELETE' })
      show({ tone: 'success', message: 'Contract deleted' })
      setOpen(false)
      onDeleted()
    } catch (err) {
      show({ tone: 'danger', message: errorMessageOf(err) })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog
        open={open}
        onClose={() => {
          if (!deleting) setOpen(false)
        }}
        title="Delete contract?"
        description={
          <>
            Delete &lsquo;<span className="break-words font-medium text-content-primary">{contract.name}</span>&rsquo;? This
            removes the PDF, extracted terms and chat history. This can&apos;t be undone.
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirm} loading={deleting}>
              Delete
            </Button>
          </>
        }
      />
    </>
  )
}
