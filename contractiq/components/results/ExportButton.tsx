'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { friendlyMessage } from '@/lib/utils/error-messages'

function filenameFrom(disposition: string | null): string {
  if (!disposition) return 'key-terms.csv'
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (star) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      // Fall back to the plain filename.
    }
  }
  const plain = /filename="([^"]+)"/i.exec(disposition)
  return plain?.[1] ?? 'key-terms.csv'
}

export function ExportButton({ contractId, disabled, className }: { contractId: string; disabled?: boolean; className?: string }) {
  const { show } = useToast()
  const [loading, setLoading] = useState(false)

  async function download() {
    setLoading(true)
    try {
      const res = await fetch(`/api/contracts/${contractId}/export?format=csv`)
      if (!res.ok) {
        let code = 'INTERNAL_ERROR'
        let message: string | undefined
        try {
          const body = (await res.json()) as { error?: { code?: string; message?: string } }
          code = body.error?.code ?? code
          message = body.error?.message
        } catch {
          // Non-JSON error body.
        }
        show({ tone: 'danger', message: friendlyMessage(code, message) })
        return
      }
      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = filenameFrom(res.headers.get('Content-Disposition'))
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(href)
    } catch {
      show({ tone: 'danger', message: 'Check your connection and try again.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={download}
      loading={loading}
      disabled={disabled}
      className={className}
      icon={<Download size={16} strokeWidth={1.75} aria-hidden />}
    >
      Export CSV
    </Button>
  )
}
