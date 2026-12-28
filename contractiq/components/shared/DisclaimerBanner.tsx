import { Scale } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export function DisclaimerBanner({ className }: { className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-3 rounded-card border border-line bg-surface-subtle px-4 py-3 text-body-sm text-content-secondary',
        className,
      )}
    >
      <Scale size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      <p>
        This is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer.
      </p>
    </div>
  )
}
