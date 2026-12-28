'use client'

import { SendHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Textarea'

const MAX = 2000
const COUNTER_FROM = 1800

export function ChatComposer({
  value,
  onChange,
  onSend,
  sending,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  sending: boolean
  disabled: boolean
}) {
  const trimmed = value.trim()
  const canSend = !disabled && !sending && trimmed.length > 0 && trimmed.length <= MAX

  return (
    <div className="border-t border-line bg-surface-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="rounded-modal border border-line-strong bg-surface-card shadow-xs transition-shadow duration-fast focus-within:ring-2 focus-within:ring-brand">
        <Textarea
          label="Ask a question"
          hideLabel
          autoGrow
          maxRows={6}
          rows={1}
          value={value}
          disabled={disabled}
          maxLength={MAX}
          placeholder={disabled ? 'Chat is available after analysis completes' : 'Ask a question about this contract…'}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (canSend) onSend()
            }
          }}
          className="resize-none border-0 bg-transparent shadow-none focus:border-0 focus:ring-0 focus-visible:outline-none"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <span className="text-body-sm tabular-nums text-content-secondary" aria-live="polite">
            {value.length > COUNTER_FROM ? `${value.length.toLocaleString('en-US')} / ${MAX.toLocaleString('en-US')}` : ''}
          </span>
          <Button
            size="sm"
            onClick={onSend}
            disabled={!canSend}
            loading={sending}
            aria-label="Send"
            icon={<SendHorizontal size={16} strokeWidth={1.75} aria-hidden />}
          >
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
      </div>
      <p className="mt-2 text-body-sm text-content-secondary">
        Answers are based only on this contract. AI-generated — not legal advice. Enter to send · Shift+Enter for a new line.
      </p>
    </div>
  )
}
