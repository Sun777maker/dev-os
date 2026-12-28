'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

type ToastTone = 'success' | 'danger' | 'neutral'
interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

const ToastContext = createContext<{ show: (t: { tone?: ToastTone; message: string }) => void } | null>(null)

const ICONS = { success: CheckCircle2, danger: AlertCircle, neutral: Info }
const ICON_CLASS: Record<ToastTone, string> = {
  success: 'text-success',
  danger: 'text-danger',
  neutral: 'text-brand',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const show = useCallback(
    ({ tone = 'neutral', message }: { tone?: ToastTone; message: string }) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-3), { id, tone, message }])
      window.setTimeout(() => dismiss(id), 4000)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone]
          return (
            <div
              key={t.id}
              role={t.tone === 'danger' ? 'alert' : 'status'}
              className="pointer-events-auto flex items-start gap-2 rounded-card border border-line bg-surface-card p-3 shadow-md"
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden className={cn('mt-0.5 shrink-0', ICON_CLASS[t.tone])} />
              <p className="flex-1 text-body-sm text-content-primary">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss"
                className="rounded-badge p-0.5 text-content-secondary hover:bg-surface-subtle"
              >
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
