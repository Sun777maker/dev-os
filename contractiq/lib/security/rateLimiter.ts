import 'server-only';
import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ApiError } from '@/lib/utils/api-error';
import { assertAdminConfigured } from '@/lib/utils/env';

export type RateAction = 'login' | 'upload' | 'process' | 'chat' | 'edit' | 'feedback' | 'export';

export const RATE_LIMITS: Record<RateAction, { max: number; windowSeconds: number; failClosed: boolean }> = {
  login: { max: 10, windowSeconds: 60, failClosed: false }, // per IP (hashed), auth_rate_limit_events
  upload: { max: 20, windowSeconds: 86_400, failClosed: true },
  process: { max: 5, windowSeconds: 3_600, failClosed: true },
  chat: { max: 30, windowSeconds: 60, failClosed: true },
  edit: { max: 60, windowSeconds: 600, failClosed: false },
  feedback: { max: 20, windowSeconds: 600, failClosed: false },
  export: { max: 30, windowSeconds: 600, failClosed: false },
};

function rateLimited(retryAfterSeconds: number): ApiError {
  const retryAfter = Math.max(1, retryAfterSeconds);
  const minutes = Math.max(1, Math.ceil(retryAfter / 60));
  return new ApiError(
    'RATE_LIMITED',
    `You're doing that too often. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    429,
    retryAfter,
  );
}

function storeFailure(action: RateAction, stage: string, code: string | undefined): void {
  console.error(`[rate-limit] ${action} ${stage}:`, code ?? 'unknown');
  if (RATE_LIMITS[action].failClosed) {
    throw new ApiError('SERVICE_UNAVAILABLE', 'The service is busy. Try again shortly.', 503);
  }
}

export async function enforceRateLimit(userId: string, action: RateAction): Promise<void> {
  const { max, windowSeconds } = RATE_LIMITS[action];
  assertAdminConfigured();
  const admin = createAdminClient();
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString();

  const { data, count, error } = await admin
    .from('rate_limit_events')
    .select('created_at', { count: 'exact' })
    .eq('user_id', userId)
    .eq('action', action)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1);

  if (error) {
    storeFailure(action, 'count', error.code);
    return;
  }

  if ((count ?? 0) >= max) {
    const oldest = (data as { created_at: string }[] | null)?.[0]?.created_at;
    const oldestMs = oldest ? Date.parse(oldest) : Date.now();
    throw rateLimited(Math.ceil((oldestMs + windowSeconds * 1000 - Date.now()) / 1000));
  }

  const { error: insertError } = await admin.from('rate_limit_events').insert({ user_id: userId, action });
  if (insertError) storeFailure(action, 'insert', insertError.code);
}

// In-memory fallback, used only if auth_rate_limit_events is unavailable (for example before
// supabase/rls-policies.sql has been run). Per-instance only, so the Supabase table is the real control.
const ipBuckets = new Map<string, number[]>();

function rateLimitInMemory(key: string, max: number, windowMs: number): void {
  const now = Date.now();
  const recent = (ipBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    ipBuckets.set(key, recent);
    throw rateLimited(Math.ceil((recent[0] + windowMs - now) / 1000));
  }
  recent.push(now);
  ipBuckets.set(key, recent);
}

/** IPs are never stored in clear: a SHA-256 of action + IP is the key. */
function hashKey(action: RateAction, ip: string): string {
  return createHash('sha256').update(`${action}:${ip}`).digest('hex');
}

/**
 * Sliding-window limit for unauthenticated endpoints (login), shared across serverless instances
 * through Supabase. Uses the service-role client so callers cannot read or reset their own counts.
 */
export async function rateLimitByIp(ip: string, action: RateAction): Promise<void> {
  const { max, windowSeconds } = RATE_LIMITS[action];
  const windowMs = windowSeconds * 1000;
  const keyHash = hashKey(action, ip);

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    rateLimitInMemory(keyHash, max, windowMs);
    return;
  }

  const admin = createAdminClient();
  const since = new Date(Date.now() - windowMs).toISOString();
  const { data, count, error } = await admin
    .from('auth_rate_limit_events')
    .select('created_at', { count: 'exact' })
    .eq('key_hash', keyHash)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1);

  if (error) {
    console.error(`[rate-limit] ${action} ip count:`, error.code ?? 'unknown');
    rateLimitInMemory(keyHash, max, windowMs);
    return;
  }

  if ((count ?? 0) >= max) {
    const oldest = (data as { created_at: string }[] | null)?.[0]?.created_at;
    const oldestMs = oldest ? Date.parse(oldest) : Date.now();
    throw rateLimited(Math.ceil((oldestMs + windowMs - Date.now()) / 1000));
  }

  const { error: insertError } = await admin.from('auth_rate_limit_events').insert({ key_hash: keyHash, action });
  if (insertError) console.error(`[rate-limit] ${action} ip insert:`, insertError.code ?? 'unknown');
}

export function getClientIp(req: NextRequest): string {
  const direct = req.headers.get('x-nf-client-connection-ip')?.trim();
  if (direct) return direct;
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  return 'unknown';
}
