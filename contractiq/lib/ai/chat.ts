import 'server-only';
import { fenceContract } from '@/lib/security/promptInjectionGuard';
import { estimateTokens, MAX_CHAT_PROMPT_TOKENS } from '@/lib/security/tokenLimiter';
import { extractCitedPages, isNotFoundReply, MISSING_CITATION_NOTE, NOT_FOUND_REPLY } from './citations';
import type { QueryType } from './classify-query';
import { buildChatSystemPrompt } from './prompts/chat';
import { complete, type ChatTurn } from './provider';

export async function answerQuestion(input: {
  contractText: string;
  pageCount: number;
  history: { role: 'user' | 'assistant'; content: string }[];
  question: string;
  queryType: QueryType;
  userId: string;
}): Promise<{ content: string; citedPages: number[]; promptTokens: number; completionTokens: number }> {
  const system: ChatTurn = {
    role: 'system',
    content: `${buildChatSystemPrompt(input.queryType)}\n\n${fenceContract(input.contractText)}`,
  };
  const question: ChatTurn = { role: 'user', content: input.question };
  const history: ChatTurn[] = input.history.map((m) => ({ role: m.role, content: m.content }));

  const total = () => [system, ...history, question].reduce((sum, m) => sum + estimateTokens(m.content), 0);
  while (history.length > 0 && total() > MAX_CHAT_PROMPT_TOKENS) history.shift();

  const res = await complete({ messages: [system, ...history, question], temperature: 0.4, maxTokens: 1000, userId: input.userId });

  let content = res.text.trim().slice(0, 7900);
  if (!content) content = NOT_FOUND_REPLY;
  const citedPages = extractCitedPages(content, input.pageCount);
  if (!isNotFoundReply(content) && citedPages.length === 0 && input.queryType !== 'history') {
    content += MISSING_CITATION_NOTE;
  }
  return { content, citedPages, promptTokens: res.promptTokens, completionTokens: res.completionTokens };
}
