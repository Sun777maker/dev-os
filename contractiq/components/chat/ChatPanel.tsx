'use client'

import { MessageSquare } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { useChat } from '@/hooks/useChat'
import type { ChatMessage } from '@/types/domain'
import { ChatComposer } from './ChatComposer'
import { ChatMessageView } from './ChatMessage'
import { MessageList } from './MessageList'
import { SuggestedQuestions } from './SuggestedQuestions'

export function ChatPanel({
  contractId,
  initialMessages,
  pageCount,
  enabled,
  onNavigate,
  onNotFound,
}: {
  contractId: string
  initialMessages: ChatMessage[]
  pageCount: number
  enabled: boolean
  onNavigate: (page: number) => void
  onNotFound: () => void
}) {
  const chat = useChat(contractId, initialMessages, { onNotFound })
  const sending = chat.status === 'sending'
  const showError = chat.status === 'error' && chat.error

  return (
    <div className="flex h-full min-h-0 flex-col">
      {chat.messages.length === 0 && !sending ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-auto px-6 py-8 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-subtle text-brand">
            <MessageSquare size={20} strokeWidth={1.75} aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="text-body-lg font-semibold text-content-primary">Ask about this contract</h3>
            <p className="text-body-sm text-content-secondary">Answers come only from this document, with page references.</p>
          </div>
          {showError ? (
            <div className="w-full text-left">
              <Alert tone="danger">{chat.error?.message}</Alert>
            </div>
          ) : null}
          <div className="w-full max-w-sm">
            <SuggestedQuestions onPick={(q) => void chat.send(q)} disabled={!enabled || sending} />
          </div>
        </div>
      ) : (
        <MessageList count={chat.messages.length} loading={sending}>
          {chat.messages.map((m) => (
            <ChatMessageView
              key={m.id}
              message={m}
              pageCount={pageCount}
              onCitation={onNavigate}
              onRetry={() => void chat.retry()}
              retryDisabled={sending}
            />
          ))}
          {showError && chat.error ? (
            chat.error.code === 'PROMPT_INJECTION' || chat.error.code === 'VALIDATION_ERROR' ? (
              <Alert tone="danger">{chat.error.message}</Alert>
            ) : (
              <Alert
                tone="danger"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void chat.retry()}>
                    Retry
                  </Button>
                }
              >
                {chat.error.code === 'RATE_LIMITED' ? chat.error.message : "Couldn't get an answer. Try again."}
              </Alert>
            )
          ) : null}
        </MessageList>
      )}
      <ChatComposer
        value={chat.draft}
        onChange={chat.setDraft}
        onSend={() => void chat.send()}
        sending={sending}
        disabled={!enabled}
      />
    </div>
  )
}
