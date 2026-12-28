import { answerQuestion } from '@/lib/ai/chat';
import { classifyQuery } from '@/lib/ai/classify-query';
import { requireAuth } from '@/lib/security/authGuard';
import { verifyContractOwnership, verifySessionOwnership } from '@/lib/security/chatSecurity';
import { sanitizeForLLM } from '@/lib/security/promptInjectionGuard';
import { enforceRateLimit } from '@/lib/security/rateLimiter';
import { assertContractSize, assertMessageLength, getMaxChatHistory } from '@/lib/security/tokenLimiter';
import {
  getOrCreateSession,
  getTrailingUnansweredUserMessage,
  insertMessage,
  listMessagesForContract,
  listRecentMessages,
  touchSession,
} from '@/lib/services/chat';
import { ApiError } from '@/lib/utils/api-error';
import { handleRoute } from '@/lib/utils/handle-route';
import { parseId, parseJson } from '@/lib/utils/parse';
import { chatMessageSchema } from '@/lib/utils/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export const GET = handleRoute<{ id: string }>(async (_req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  await verifyContractOwnership(supabase, user.id, id, 'id');
  const { sessionId, messages } = await listMessagesForContract(supabase, user.id, id);
  return Response.json({ session_id: sessionId, messages });
});

export const POST = handleRoute<{ id: string }>(async (req, { params }) => {
  const { supabase, user } = await requireAuth();
  const id = parseId(params.id);
  await enforceRateLimit(user.id, 'chat');
  const { message } = await parseJson(req, chatMessageSchema);
  assertMessageLength(message);
  const question = sanitizeForLLM(message);

  const contract = await verifyContractOwnership(supabase, user.id, id);
  if (contract.status !== 'completed') {
    throw new ApiError('CONTRACT_NOT_READY', "This contract hasn't finished processing.", 409);
  }
  assertContractSize(contract.contract_text);

  const created = await getOrCreateSession(supabase, user.id, id);
  const session = await verifySessionOwnership(supabase, user.id, created.id);

  const pending = await getTrailingUnansweredUserMessage(supabase, user.id, session.id);
  const userMsg =
    pending && pending.content === question
      ? pending
      : await insertMessage(supabase, { session_id: session.id, user_id: user.id, role: 'user', content: question });

  const recent = await listRecentMessages(supabase, user.id, session.id, getMaxChatHistory() + 1);
  const history = recent
    .filter((m) => m.id !== userMsg.id)
    .slice(-getMaxChatHistory())
    .map((m) => ({ role: m.role, content: m.content }));

  const queryType = classifyQuery(question);
  const answer = await answerQuestion({
    contractText: contract.contract_text,
    pageCount: contract.page_count,
    history,
    question,
    queryType,
    userId: user.id,
  });

  const assistantMsg = await insertMessage(supabase, {
    session_id: session.id,
    user_id: user.id,
    role: 'assistant',
    content: answer.content,
    cited_pages: answer.citedPages,
    query_type: queryType,
    prompt_tokens: answer.promptTokens,
    completion_tokens: answer.completionTokens,
  });
  await touchSession(supabase, user.id, session.id);

  return Response.json({ user_message: userMsg, assistant_message: assistantMsg });
});
