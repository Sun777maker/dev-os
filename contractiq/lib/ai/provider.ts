import 'server-only';
import OpenAI, { APIError } from 'openai';
import { createHash } from 'node:crypto';
import { getOpenAIKey } from '@/lib/utils/env';
import { ApiError } from '@/lib/utils/api-error';

export const MODEL = 'gpt-4o';
let client: OpenAI | null = null;
// maxRetries: 2 means 3 attempts with SDK exponential backoff on 408/409/429/5xx and timeouts (index R9)
const getClient = () => (client ??= new OpenAI({ apiKey: getOpenAIKey(), timeout: 25_000, maxRetries: 2 }));

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export interface CompletionResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
}

export async function complete(opts: {
  messages: ChatTurn[];
  temperature: number;
  maxTokens: number;
  json?: boolean;
  userId: string;
}): Promise<CompletionResult> {
  try {
    const res = await getClient().chat.completions.create({
      model: MODEL,
      messages: opts.messages,
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
      ...(opts.json ? { response_format: { type: 'json_object' as const } } : {}),
      user: createHash('sha256').update(opts.userId).digest('hex').slice(0, 32),
    });
    return {
      text: res.choices[0]?.message?.content ?? '',
      promptTokens: res.usage?.prompt_tokens ?? 0,
      completionTokens: res.usage?.completion_tokens ?? 0,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err; // CONFIG_ERROR
    const status = err instanceof APIError ? err.status : undefined;
    console.error('[ai] completion failed', status ?? (err instanceof Error ? err.name : 'unknown'));
    throw new ApiError('AI_UNAVAILABLE', "We couldn't analyse this contract. Try again in a few minutes.", 502);
  }
}
