const STEPS = [
  { title: 'Upload your PDF', body: 'NDA or MSA, up to 20 pages.' },
  { title: 'Review key terms', body: 'Verify flagged items in the side-by-side viewer.' },
  { title: 'Ask follow-up questions', body: 'Get answers with page citations.' },
]

export function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="flex flex-col gap-8">
      <h2 id="how-heading" className="text-h4 text-content-primary">
        How it works
      </h2>
      <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-card border border-line bg-surface-card p-6">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-body-sm font-semibold tabular-nums text-content-inverse">
              {i + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-body-lg font-semibold text-content-primary">{s.title}</h3>
              <p className="text-body-sm text-content-secondary">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
