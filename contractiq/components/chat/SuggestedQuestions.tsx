'use client'

const QUESTIONS = [
  'Is there an auto-renewal clause?',
  'What happens if I breach this agreement?',
  'What is the governing law?',
]

export function SuggestedQuestions({ onPick, disabled }: { onPick: (q: string) => void; disabled: boolean }) {
  return (
    <ul className="flex w-full flex-col gap-2" aria-label="Suggested questions">
      {QUESTIONS.map((q) => (
        <li key={q}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(q)}
            className="w-full rounded-button border border-line bg-surface-card px-3 py-2 text-left text-body-sm text-content-primary transition-colors duration-fast hover:border-brand hover:bg-brand-subtle disabled:cursor-not-allowed disabled:text-content-disabled"
          >
            {q}
          </button>
        </li>
      ))}
    </ul>
  )
}
