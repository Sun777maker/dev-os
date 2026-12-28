import { requireAuth } from '@/lib/security/authGuard';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { updateKeyTermValue } from '@/lib/services/key-terms';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseId, parseJson } from '@/lib/utils/parse';
import { updateKeyTermSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';

export const PATCH = handleRoute<{ id: string }>(async (req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  await enforceRateLimit(user.id, 'edit');
  const { value } = await parseJson(req, updateKeyTermSchema);
  const keyTerm = await updateKeyTermValue(supabase, user.id, id, value);
  if (!keyTerm) throw new ApiError('NOT_FOUND', 'Not found', 404);
  return Response.json({ key_term: keyTerm });
});
