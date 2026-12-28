'use client'

import { useEffect, useRef, useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Textarea'
import { useToast } from '@/components/ui/Toast'
import { apiFetch, errorMessageOf } from '@/lib/utils/api-client'
import { cn } from '@/lib/utils/cn'
import type { Feedback } from '@/types/domain'

type Rating = 'up' | 'down'
const MAX_COMMENT = 1000

export function FeedbackControl({ contractId, initial }: { contractId: string; initial: Feedback | null }) {
  const { show } = useToast()
  const [rating, setRating] = useState<Rating | null>(initial?.rating ?? null)
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [popover, setPopover] = useState(false)
  const [sending, setSending] = useState(false)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const latest = useRef(0)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!popover) return
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setPopover(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPopover(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [popover])

  function post(next: Rating, withComment: string | undefined, previous: Rating | null): Promise<boolean> {
    const ticket = ++latest.current
    let ok = false
    queue.current = queue.current.then(async () => {
      try {
        await apiFetch('/api/feedback', {
          method: 'POST',
          body: JSON.stringify({ contract_id: contractId, rating: next, comment: withComment }),
        })
        ok = true
      } catch (err) {
        if (ticket === latest.current) {
          setRating(previous)
          setPopover(false)
        }
        show({ tone: 'danger', message: errorMessageOf(err) })
      }
    })
    return queue.current.then(() => ok)
  }

  async function choose(next: Rating) {
    const previous = rating
    setRating(next)
    setPopover(true)
    const ok = await post(next, comment.trim() || undefined, previous)
    if (ok && !popover) show({ tone: 'success', message: 'Thanks for your feedback' })
  }

  async function sendComment() {
    if (!rating) return
    setSending(true)
    const ok = await post(rating, comment.trim() || undefined, rating)
    setSending(false)
    if (ok) {
      setPopover(false)
      show({ tone: 'success', message: 'Thanks for your feedback' })
    }
  }

  const options: { id: Rating; label: string; Icon: typeof ThumbsUp; active: string }[] = [
    { id: 'up', label: 'Helpful', Icon: ThumbsUp, active: 'bg-success-subtle text-success-text hover:bg-success-subtle' },
    { id: 'down', label: 'Not helpful', Icon: ThumbsDown, active: 'bg-danger-subtle text-danger hover:bg-danger-subtle' },
  ]

  return (
    <div ref={rootRef} className="relative flex items-center gap-1">
      {options.map(({ id, label, Icon, active }) => (
        <button
          key={id}
          type="button"
          aria-pressed={rating === id}
          aria-label={label}
          title={label}
          onClick={() => void choose(id)}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-button text-content-secondary transition-colors duration-fast hover:bg-surface-subtle hover:text-content-primary',
            rating === id && active,
          )}
        >
          <Icon size={16} strokeWidth={1.75} aria-hidden />
        </button>
      ))}
      {popover ? (
        <div
          role="dialog"
          aria-label="Add a comment"
          className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-modal border border-line bg-surface-card p-4 shadow-md"
        >
          <Textarea
            label="Anything to add? (optional)"
            value={comment}
            maxLength={MAX_COMMENT}
            rows={3}
            onChange={(e) => setComment(e.target.value)}
            hint={`${comment.length} / ${MAX_COMMENT}`}
          />
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPopover(false)}>
              Skip
            </Button>
            <Button size="sm" onClick={() => void sendComment()} loading={sending}>
              Send
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
