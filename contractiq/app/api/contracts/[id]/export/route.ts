import { requireAuth } from '@/lib/security/authGuard';
import { verifyContractOwnership } from '@/lib/security/chatSecurity';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { buildKeyTermsCsv } from '@/lib/services/export';
import { listKeyTerms } from '@/lib/services/key-terms';
import { ApiError } from '@/lib/utils/api-error';
import { toSafeFilename } from '@/lib/utils/format';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseId, parseQuery } from '@/lib/utils/parse';
import { exportQuerySchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';

export const GET = handleRoute<{ id: string }>(async (req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  await enforceRateLimit(user.id, 'export');
  parseQuery(req, exportQuerySchema);

  const contract = await verifyContractOwnership(supabase, user.id, id, 'id,name,status');
  if (contract.status !== 'completed') {
    throw new ApiError('CONTRACT_NOT_READY', "This contract hasn't finished processing.", 409);
  }

  const terms = await listKeyTerms(supabase, user.id, id);
  const csv = buildKeyTermsCsv(terms);

  const utf8Name = `${contract.name.replace(/\.pdf$/i, '').trim() || 'contract'}-key-terms.csv`;
  const asciiName = `${toSafeFilename(contract.name).replace(/\.pdf$/, '')}-key-terms.csv`;

  return new Response('\uFEFF' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`,
      'Cache-Control': 'no-store',
    },
  });
});
