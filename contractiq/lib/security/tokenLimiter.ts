import 'server-only';
import { ApiError } from '@/lib/utils/api-error';

// Product limits (PRD §5). They are stricter than the generic ceilings in the security
// baseline (200 pages, 5,000-character messages), so the stricter values win.
export const MAX_FILE_BYTES = 10_485_760; // 10 MB, equals the storage bucket limit
export const MAX_PAGES = 20;
export const MIN_WORDS = 100; // fewer means a scanned/image PDF
export const MAX_CONTRACT_TOKENS = 15_000;
export const MAX_MESSAGE_CHARS = 2_000;
export const MAX_CUSTOM_TERMS = 5;
export const MAX_CHAT_PROMPT_TOKENS = 100_000; // history trimmed oldest-first above this
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);
export { getMaxChatHistory } from '@/lib/utils/env';

export function assertFileSize(bytes: number): void {
  if (bytes <= 0) throw new ApiError('INVALID_FILE', 'This file is empty.', 400);
  if (bytes > MAX_FILE_BYTES) throw new ApiError('FILE_TOO_LARGE', 'Files are limited to 10 MB.', 413);
}

export function assertPageCount(pages: number): void {
  if (pages > MAX_PAGES) throw new ApiError('TOO_MANY_PAGES', 'Contracts are limited to 20 pages.', 422);
}

export function assertMessageLength(message: string): void {
  if (message.length > MAX_MESSAGE_CHARS) {
    throw new ApiError('VALIDATION_ERROR', 'message: Questions are limited to 2,000 characters', 422);
  }
}

/** Re-checks stored contract text before it is sent to the model (defence in depth against oversized rows). */
export function assertContractSize(text: string): void {
  if (estimateTokens(text) > MAX_CONTRACT_TOKENS) {
    throw new ApiError('CONTRACT_TOO_LONG', 'This contract is too long for now — longer contract support is coming.', 422);
  }
}
