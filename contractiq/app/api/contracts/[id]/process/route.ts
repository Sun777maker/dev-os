import { extractKeyTerms, type ExtractionOutput } from '@/lib/ai/extract';
import { normaliseTermName, standardTermNames } from '@/lib/ai/prompts/term-library';
import { requireAuth } from '@/lib/security/authGuard';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { STALE_PROCESSING_MS } from '@/lib/utils/contract-status';
import { sanitizeForLLM } from '@/lib/security/promptInjectionGuard';
import { assertContractSize } from '@/lib/security/tokenLimiter';
import { assertWithinQuota, recordUsage } from '@/lib/security/usage';
import { completeContract, getContractForProcessing, setContractStatus } from '@/lib/services/contracts';
import { dbError } from '@/lib/services/db';
import { listKeyTerms, replaceKeyTerms } from '@/lib/services/key-terms';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseId, parseJson } from '@/lib/utils/parse';
import { processContractSchema } from '@/lib/utils/validation';
import type { ContractType } from '@/types/domain';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function assertCustomTermsNotStandard(customTerms: string[], type: ContractType): void {
  const standard = new Set(standardTermNames(type).map(normaliseTermName));
  if (customTerms.some((t) => standard.has(normaliseTermName(t)))) {
    throw new ApiError('VALIDATION_ERROR', 'custom_terms: Already included', 422);
  }
}

export const POST = handleRoute<{ id: string }>(async (req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  await enforceRateLimit(user.id, 'process');
  const body = await parseJson(req, processContractSchema);
  // Custom term names are inserted into the extraction prompt, so they pass the injection guard too.
  body.custom_terms = body.custom_terms.map(sanitizeForLLM);

  const contract = await getContractForProcessing(supabase, user.id, id);
  if (!contract) throw new ApiError('NOT_FOUND', 'Not found', 404);
  assertCustomTermsNotStandard(body.custom_terms, contract.contract_type);
  assertContractSize(contract.contract_text);

  if (contract.status === 'processing' && Date.now() - Date.parse(contract.updated_at) < STALE_PROCESSING_MS) {
    throw new ApiError('ALREADY_PROCESSING', 'This contract is already being analysed.', 409);
  }

  await assertWithinQuota(user.id, id);

  const { error: deleteError } = await supabase
    .from('custom_key_terms')
    .delete()
    .eq('contract_id', id)
    .eq('user_id', user.id);
  if (deleteError) dbError('process.customTerms.delete', deleteError.code);
  if (body.custom_terms.length > 0) {
    const { error: insertError } = await supabase
      .from('custom_key_terms')
      .insert(body.custom_terms.map((t) => ({ contract_id: id, user_id: user.id, term_name: t, is_manual: true })));
    if (insertError) dbError('process.customTerms.insert', insertError.code);
  }

  await setContractStatus(user.id, id, 'processing', { error_message: null });

  const t0 = Date.now();
  let out: ExtractionOutput;
  try {
    out = await extractKeyTerms({
      text: contract.contract_text,
      contractType: contract.contract_type,
      customTerms: body.custom_terms,
      pageCount: contract.page_count,
      userId: user.id,
    });
    await replaceKeyTerms(supabase, user.id, id, out.terms);
  } catch (err) {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    await setContractStatus(user.id, id, 'error', { error_message: code }).catch(() => undefined);
    throw err;
  }

  const completed = await completeContract(user.id, id, {
    detected_type: out.detectedType,
    prompt_tokens: out.promptTokens,
    completion_tokens: out.completionTokens,
    processing_ms: Date.now() - t0,
  });
  if (!completed) throw new ApiError('NOT_FOUND', 'Not found', 404);

  await recordUsage(user.id, id);

  const keyTerms = await listKeyTerms(supabase, user.id, id);
  return Response.json({
    contract: { id, status: 'completed', detected_type: out.detectedType, processed_at: completed.processed_at },
    key_terms: keyTerms,
  });
});
