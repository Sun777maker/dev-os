import { requireAuth } from '@/lib/security/authGuard';
import { verifyContractOwnership } from '@/lib/security/chatSecurity';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { upsertFeedback } from '@/lib/services/feedback';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseJson } from '@/lib/utils/parse';
import { feedbackSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';

export const POST = handleRoute(async (req) => {
  const { supabase, user } = await requireAuth();
  await enforceRateLimit(user.id, 'feedback');
  const body = await parseJson(req, feedbackSchema);
  const contract = await verifyContractOwnership(supabase, user.id, body.contract_id, 'id,status');
  if (contract.status !== 'completed') {
    throw new ApiError('CONTRACT_NOT_READY', "This contract hasn't finished processing.", 409);
  }
  const feedback = await upsertFeedback(supabase, user.id, body);
  return Response.json({ feedback });
});
