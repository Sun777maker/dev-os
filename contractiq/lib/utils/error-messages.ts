const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Please sign in.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  EMAIL_NOT_CONFIRMED: 'Please confirm your email first.',
  NOT_FOUND: 'Not found',
  RATE_LIMITED: "You're doing that too often. Try again in a few minutes.",
  USAGE_LIMIT_REACHED: "You've used all the analyses included in your plan.",
  PROMPT_INJECTION: "That message can't be processed. Rephrase your question about the contract.",
  INVALID_FILE: 'Only PDF files are supported.',
  FILE_TOO_LARGE: 'Files are limited to 10 MB.',
  TOO_MANY_PAGES: 'Contracts are limited to 20 pages.',
  SCANNED_PDF: 'Scanned PDFs are not supported yet.',
  CONTRACT_TOO_LONG: 'This contract is too long for now — longer contract support is coming.',
  PDF_PARSE_FAILED: "We couldn't read this PDF. It may be damaged or password-protected.",
  UPLOAD_NOT_FOUND: "The uploaded file wasn't found. Please upload again.",
  ALREADY_PROCESSING: 'This contract is already being analysed.',
  CONTRACT_NOT_READY: "This contract hasn't finished processing.",
  AI_UNAVAILABLE: "We couldn't analyse this contract. Try again in a few minutes.",
  AI_INVALID_OUTPUT: "We couldn't analyse this contract. Try again in a few minutes.",
  SERVICE_UNAVAILABLE: 'The service is busy. Try again shortly.',
  CONFIG_ERROR: 'Server is not configured.',
  INTERNAL_ERROR: 'Something went wrong. Try again.',
};

/** Codes whose server message carries useful specifics (counts, minutes, field names). */
const PREFER_SERVER_MESSAGE = new Set(['RATE_LIMITED', 'USAGE_LIMIT_REACHED', 'VALIDATION_ERROR']);

export function friendlyMessage(code: string, fallback?: string): string {
  if (PREFER_SERVER_MESSAGE.has(code) && fallback) return fallback;
  return MESSAGES[code] ?? fallback ?? 'Something went wrong. Try again.';
}
