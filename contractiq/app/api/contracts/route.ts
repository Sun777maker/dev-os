import { requireAuth } from '@/lib/security/authGuard';
import { listContracts } from '@/lib/services/contracts';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseQuery } from '@/lib/utils/parse';
import { listContractsQuerySchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';

export const GET = handleRoute(async (req) => {
  const { supabase, user } = await requireAuth();
  const opts = parseQuery(req, listContractsQuerySchema);
  const contracts = await listContracts(supabase, user.id, opts);
  return Response.json({ contracts });
});
