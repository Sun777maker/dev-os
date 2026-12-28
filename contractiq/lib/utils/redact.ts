/** Scrubs credential-shaped substrings before anything is written to a log. */
const WHOLE_MATCH_PATTERNS: RegExp[] = [
  /sk-(?:proj-)?[A-Za-z0-9_-]{8,}/g, // OpenAI keys (full or partially echoed by SDK errors)
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWTs (Supabase anon / service role / sessions)
  /sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}/g, // Supabase new-style keys
  /Bearer\s+[A-Za-z0-9._-]{8,}/gi,
]
// Keeps the label ("password=") and hides only the value.
const LABELLED_VALUE = /\b(api[_-]?key|apikey|password|token|secret)(["'\s:=]+)[^\s"',}]+/gi

export function redactSecrets(input: string): string {
  const scrubbed = WHOLE_MATCH_PATTERNS.reduce((out, re) => out.replace(re, '[redacted]'), input)
  return scrubbed.replace(LABELLED_VALUE, (_match, label: string, sep: string) => `${label}${sep}[redacted]`)
}
