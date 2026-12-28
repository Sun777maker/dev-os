import { createAdminClient } from '@/lib/supabase/admin';
import { extractText } from '@/lib/pdf/extract-text';
import { requireAuth } from '@/lib/security/authGuard';
import { validateFileUpload } from '@/lib/security/inputValidator';
import { assertPageCount, MAX_CONTRACT_TOKENS, MIN_WORDS } from '@/lib/security/tokenLimiter';
import { createContract, findUploadedContract } from '@/lib/services/contracts';
import { CONTRACTS_BUCKET, removeUserObject } from '@/lib/services/storage';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseJson } from '@/lib/utils/parse';
import { finalizeUploadSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[a-z0-9.-]{1,100}\.pdf$/;

function deriveName(filename: string): string {
  const name = filename
    .replace(/\.pdf$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return name || 'Untitled contract';
}

export const POST = handleRoute(async (req) => {
  const { supabase, user } = await requireAuth();
  const body = await parseJson(req, finalizeUploadSchema);

  if (!body.upload_path.startsWith(`${user.id}/${body.contract_id}/`) || !PATH_RE.test(body.upload_path)) {
    throw new ApiError('VALIDATION_ERROR', 'upload_path: Invalid upload path', 422);
  }

  const existing = await findUploadedContract(supabase, user.id, body.contract_id);
  if (existing) return Response.json({ contract: existing });

  const { data, error } = await createAdminClient().storage.from(CONTRACTS_BUCKET).download(body.upload_path);
  if (error || !data) {
    throw new ApiError('UPLOAD_NOT_FOUND', "The uploaded file wasn't found. Please upload again.", 422);
  }

  const bytes = new Uint8Array(await data.arrayBuffer());
  const reject = async (err: ApiError): Promise<never> => {
    await removeUserObject(user.id, body.upload_path);
    throw err;
  };

  try {
    validateFileUpload({ filename: body.original_filename, mimeType: data.type, bytes });
  } catch (err) {
    if (err instanceof ApiError) await reject(err);
    throw err;
  }

  let result;
  try {
    result = await extractText(Buffer.from(bytes));
  } catch (err) {
    if (err instanceof ApiError) await reject(err);
    throw err;
  }

  try {
    assertPageCount(result.pageCount);
  } catch (err) {
    if (err instanceof ApiError) await reject(err);
    throw err;
  }
  if (result.wordCount < MIN_WORDS) {
    await reject(new ApiError('SCANNED_PDF', 'Scanned PDFs are not supported yet.', 422));
  }
  if (result.tokenEstimate > MAX_CONTRACT_TOKENS) {
    await reject(
      new ApiError('CONTRACT_TOO_LONG', 'This contract is too long for now — longer contract support is coming.', 422),
    );
  }

  const contract = await createContract({
    id: body.contract_id,
    userId: user.id,
    name: deriveName(body.original_filename),
    originalFilename: body.original_filename,
    contractType: body.contract_type,
    text: result.text,
    pageCount: result.pageCount,
    wordCount: result.wordCount,
    tokenEstimate: result.tokenEstimate,
    filePath: body.upload_path,
    fileSizeBytes: bytes.byteLength,
  });
  if (!contract) await reject(new ApiError('INTERNAL_ERROR', 'Internal server error', 500));

  return Response.json({ contract }, { status: 201 });
});
