import { randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/security/authGuard';
import { assertSafeFilename } from '@/lib/security/inputValidator';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { CONTRACTS_BUCKET } from '@/lib/services/storage';
import { ApiError } from '@/lib/utils/api-error';
import { toSafeFilename } from '@/lib/utils/format';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseJson } from '@/lib/utils/parse';
import { uploadUrlSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = handleRoute(async (req) => {
  const { user } = await requireAuth();
  await enforceRateLimit(user.id, 'upload');
  const { filename } = await parseJson(req, uploadUrlSchema);
  assertSafeFilename(filename);

  const contractId = randomUUID();
  const uploadPath = `${user.id}/${contractId}/${toSafeFilename(filename)}`;
  const { data, error } = await createAdminClient().storage.from(CONTRACTS_BUCKET).createSignedUploadUrl(uploadPath);
  if (error || !data) {
    console.error('[storage] createSignedUploadUrl failed');
    throw new ApiError('INTERNAL_ERROR', 'Internal server error', 500);
  }

  return Response.json({ contract_id: contractId, upload_path: uploadPath, token: data.token });
});
