import { FileSearch, Gauge, ListPlus, MessagesSquare } from 'lucide-react'

const ITEMS = [
  { Icon: FileSearch, title: 'Page-level references', body: 'Click any term to jump to its page.' },
  { Icon: Gauge, title: 'Confidence on every term', body: 'Low-confidence items are flagged for review.' },
  { Icon: ListPlus, title: 'Your own terms', body: 'Add up to 5 custom terms per contract.' },
  { Icon: MessagesSquare, title: 'Grounded chat', body: 'Answers cite pages and never guess.' },
]

export function ValueProps() {
  return (
    <section aria-labelledby="value-heading" className="flex flex-col gap-8">
      <h2 id="value-heading" className="text-h4 text-content-primary">
        Built for verification
      </h2>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(({ Icon, title, body }) => (
          <li key={title} className="flex flex-col gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-button bg-brand-subtle text-brand">
              <Icon size={20} strokeWidth={1.75} aria-hidden />
            </span>
            <h3 className="text-body-lg font-semibold text-content-primary">{title}</h3>
            <p className="text-body-sm text-content-secondary">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
