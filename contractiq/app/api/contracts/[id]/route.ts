import { requireAuth } from '@/lib/security/authGuard';
import { deleteContract, getContractDetail, touchLastAccessed } from '@/lib/services/contracts';
import { listKeyTerms } from '@/lib/services/key-terms';
import { createSignedPdfUrl } from '@/lib/services/storage';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseId } from '@/lib/utils/parse';

export const dynamic = 'force-dynamic';

export const GET = handleRoute<{ id: string }>(async (_req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  const found = await getContractDetail(supabase, user.id, id);
  if (!found) throw new ApiError('NOT_FOUND', 'Not found', 404);

  const [keyTerms, signedUrl] = await Promise.all([
    listKeyTerms(supabase, user.id, id),
    found.filePath ? createSignedPdfUrl(supabase, found.filePath) : Promise.resolve(null),
  ]);
  touchLastAccessed(supabase, user.id, id);

  return Response.json({ contract: found.detail, key_terms: keyTerms, signed_url: signedUrl });
});

export const DELETE = handleRoute<{ id: string }>(async (_req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  const deleted = await deleteContract(supabase, user.id, id);
  if (!deleted) throw new ApiError('NOT_FOUND', 'Not found', 404);
  return new Response(null, { status: 204 });
});
