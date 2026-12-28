import 'server-only';
import { ApiError } from '@/lib/utils/api-error';
import { assertFileSize } from './tokenLimiter';

export * from '@/lib/utils/validation';

// ContractIQ analyses PDFs only (pdf-parse, react-pdf and the bucket's allowed_mime_types),
// so .docx is deliberately not on the allow list.
export const ALLOWED_EXTENSIONS = ['.pdf'] as const;
export const ALLOWED_MIME_TYPES = ['application/pdf'] as const;
const BLOCKED_EXTENSIONS = /\.(exe|js|mjs|cjs|php|zip|sh|bat|cmd|py|rb|ps1)(\.|$)/i;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const ONLY_PDF = 'Only PDF files are supported.';

/** Step 1: extension — blocklist first (catches double extensions such as x.exe.pdf), then allow list. */
export function assertSafeFilename(name: string): void {
  if (BLOCKED_EXTENSIONS.test(name)) throw new ApiError('INVALID_FILE', ONLY_PDF, 400);
  const lower = name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) throw new ApiError('INVALID_FILE', ONLY_PDF, 400);
}

/** Step 2: MIME type as reported by storage (enforced again by the bucket's allowed_mime_types). */
export function assertAllowedMime(mimeType: string | null | undefined): void {
  const base = (mimeType ?? '').split(';')[0].trim().toLowerCase();
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(base)) throw new ApiError('INVALID_FILE', ONLY_PDF, 400);
}

/**
 * Full upload check, in order: extension → MIME type → size → content signature.
 * The signature check means a renamed non-PDF is rejected even if its name and MIME type look right.
 */
export function validateFileUpload(file: { filename: string; mimeType: string | null | undefined; bytes: Uint8Array }): void {
  assertSafeFilename(file.filename);
  assertAllowedMime(file.mimeType);
  assertFileSize(file.bytes.byteLength);
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (file.bytes[i] !== PDF_MAGIC[i]) throw new ApiError('INVALID_FILE', ONLY_PDF, 400);
  }
}
