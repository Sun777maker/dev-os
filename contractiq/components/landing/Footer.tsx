export function Footer() {
  return (
    <footer className="border-t border-line py-10 text-body-sm text-content-secondary">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 md:px-28">
        <p>ContractIQ is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer.</p>
        <p>Powered by OpenAI GPT-4o</p>
        <p>© {new Date().getFullYear()} ContractIQ</p>
      </div>
    </footer>
  )
}
