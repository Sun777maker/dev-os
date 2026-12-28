import 'server-only';
import { ApiError } from './api-error';

export function getOpenAIKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new ApiError('CONFIG_ERROR', 'Server is not configured.', 500);
  return key;
}

export function getMaxChatHistory(): number {
  const parsed = Number.parseInt(process.env.MAX_CHAT_HISTORY ?? '', 10);
  const value = Number.isFinite(parsed) ? parsed : 100;
  return Math.min(200, Math.max(1, value));
}

export function assertSupabaseConfigured(): void {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new ApiError('CONFIG_ERROR', 'Server is not configured.', 500);
  }
}

export function assertAdminConfigured(): void {
  assertSupabaseConfigured();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ApiError('CONFIG_ERROR', 'Server is not configured.', 500);
  }
}
