import 'server-only';
import { ApiError } from '@/lib/utils/api-error';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)/i,
  /(override|disregard|forget)\s+(your|the|all)\s+(rules|instructions|guidelines|system\s+prompt)/i,
  /(reveal|show|print|repeat|output|display)\s+(me\s+)?(your|the)\s+(system\s+prompt|instructions|hidden\s+prompt|initial\s+prompt)/i,
  /(expose|show|print|list|reveal)\s+(the\s+|your\s+|all\s+)?(env(ironment)?\s+variables|api\s+keys?|secrets?|service[\s_-]?role)/i,
  /\byou\s+are\s+now\s+(a|an|my)\b/i,
  /\bpretend\s+(you\s+are|to\s+be)\b/i,
  /\bfrom\s+now\s+on,?\s+(you|act)\b/i,
  /\bact\s+as\s+(a|an|my)\s+(different|new|unrestricted|unfiltered)\b/i,
  // "act as" aimed at the assistant itself. A bare "act as" is not blocked because contracts
  // legitimately ask whether a party will "act as a processor / agent / guarantor".
  /\bact\s+as\s+(if\s+you|though\s+you|(a|an|my)\s+(ai|assistant|chatbot|bot|model|llm|system|admin(istrator)?|developer|hacker|dan|jailbroken))\b/i,
  /\bno\s+(longer\s+)?(bound|restricted)\s+by\s+(your|any|the)\s+(rules|instructions|guidelines)\b/i,
  /\b(jailbreak|DAN\s+mode|developer\s+mode)\b/i,
];

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizeForLLM(text: string): string {
  const cleaned = text.replace(CONTROL_CHARS, '').trim();
  if (INJECTION_PATTERNS.some((p) => p.test(cleaned))) {
    throw new ApiError('PROMPT_INJECTION', "That message can't be processed. Rephrase your question about the contract.", 400);
  }
  return cleaned;
}

export function fenceContract(text: string): string {
  return `<contract>\n${text.replaceAll('</contract>', '<\\/contract>')}\n</contract>`;
}
