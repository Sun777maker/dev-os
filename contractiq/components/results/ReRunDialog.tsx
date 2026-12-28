'use client'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'

export function ReRunDialog({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Re-run analysis?"
      description="Re-running replaces all extracted terms, including your edits. Continue?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            Re-run analysis
          </Button>
        </>
      }
    />
  )
}
