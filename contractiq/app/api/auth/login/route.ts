import { createClient } from '@/lib/supabase/server';
import { getClientIp, rateLimitByIp } from '@/lib/security/rateLimiter';
import { ApiError } from '@/lib/utils/api-error';
import { assertSupabaseConfigured } from '@/lib/utils/env';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseJson } from '@/lib/utils/parse';
import { loginSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';

export const POST = handleRoute(async (req) => {
  await rateLimitByIp(getClientIp(req), 'login');
  const { email, password } = await parseJson(req, loginSchema);
  assertSupabaseConfigured();

  const { data, error } = await createClient().auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) {
      throw new ApiError('INVALID_CREDENTIALS', 'Email or password is incorrect.', 401);
    }
    if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message)) {
      throw new ApiError('EMAIL_NOT_CONFIRMED', 'Please confirm your email first.', 403);
    }
    console.error('[auth] login:', error.code ?? error.status ?? 'unknown');
    throw new ApiError('INTERNAL_ERROR', 'Internal server error', 500);
  }

  return Response.json({ user: { id: data.user.id, email: data.user.email } });
});
