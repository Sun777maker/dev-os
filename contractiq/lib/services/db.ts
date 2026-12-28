import 'server-only';
import { ApiError } from '@/lib/utils/api-error';

export function dbError(fn: string, code: string | undefined): never {
  console.error(`[db] ${fn}:`, code ?? 'unknown');
  throw new ApiError('INTERNAL_ERROR', 'Internal server error', 500);
}
