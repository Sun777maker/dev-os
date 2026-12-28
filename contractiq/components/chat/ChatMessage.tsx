'use client'

import { useState } from 'react'
import { Check, Copy, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { formatDate, formatRelative } from '@/lib/utils/format'
import type { ChatUiMessage } from '@/hooks/useChat'
import { CitationChip } from './CitationChip'
import { RichText } from './RichText'

export function ChatMessageView({
  message,
  pageCount,
  onCitation,
  onRetry,
  retryDisabled,
}: {
  message: ChatUiMessage
  pageCount: number
  onCitation: (page: number) => void
  onRetry: () => void
  retryDisabled: boolean
}) {
  const [copied, setCopied] = useState(false)
  const time = (
    <time dateTime={message.created_at} title={formatDate(message.created_at)} className="text-body-sm text-content-secondary">
      {formatRelative(message.created_at)}
    </time>
  )

  if (message.role === 'user') {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-card rounded-br-badge bg-brand-subtle px-3 py-2 text-body-lg text-content-primary">
          {message.content}
        </div>
        {message.failed ? (
          <div className="flex items-center gap-2">
            <span className="text-body-sm text-danger">Not sent</span>
            <Button variant="ghost" size="sm" onClick={onRetry} disabled={retryDisabled}>
              Retry
            </Button>
          </div>
        ) : (
          time
        )}
      </div>
    )
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  const sources = message.cited_pages.filter((p) => p >= 1 && p <= pageCount)

  return (
    <article className="group flex flex-col gap-2" aria-label="ContractIQ answer">
      <div className="flex items-center gap-2">
        <Sparkles size={16} strokeWidth={1.75} aria-hidden className="text-brand" />
        <span className="text-body-sm text-content-secondary">ContractIQ</span>
        <span aria-hidden className="text-content-disabled">
          ·
        </span>
        {time}
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? 'Copied' : 'Copy answer'}
          title={copied ? 'Copied' : 'Copy'}
          className="ml-auto flex h-8 w-8 items-center justify-center rounded-button text-content-secondary opacity-0 transition-opacity duration-fast hover:bg-surface-subtle hover:text-content-primary focus-visible:opacity-100 group-hover:opacity-100"
        >
          {copied ? <Check size={16} strokeWidth={1.75} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
        </button>
      </div>
      <RichText text={message.content} pageCount={pageCount} onCitation={onCitation} />
      {sources.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1 border-t border-line pt-2">
          <span className="mr-1 text-body-sm text-content-secondary">Sources</span>
          {sources.map((p) => (
            <CitationChip key={p} page={p} onClick={onCitation} variant="source" />
          ))}
        </div>
      ) : null}
    </article>
  )
}
