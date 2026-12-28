import 'server-only';
import { normaliseForMatch, splitPages } from '@/lib/pdf/page-markers';
import { ApiError } from '@/lib/utils/api-error';
import type { ContractType, DetectedType } from '@/types/domain';
import { buildExtractionMessages } from './prompts/extraction';
import { normaliseTermName, TERM_LIBRARY, type TermDefinition } from './prompts/term-library';
import { complete, type ChatTurn } from './provider';
import { extractionOutputSchema, type ExtractionModelOutput } from './schemas';

export interface ExtractedTerm {
  term_name: string;
  value: string | null;
  page_number: number | null;
  confidence_score: number;
  source_sentence: string | null;
  is_custom: boolean;
  sort_order: number;
}
export interface ExtractionOutput {
  detectedType: DetectedType;
  terms: ExtractedTerm[];
  promptTokens: number;
  completionTokens: number;
}

interface RequestedTerm extends TermDefinition {
  is_custom: boolean;
}

const INVALID_OUTPUT = () =>
  new ApiError('AI_INVALID_OUTPUT', "We couldn't analyse this contract. Try again in a few minutes.", 422);

function parseOutput(text: string): ExtractionModelOutput | null {
  try {
    const result = extractionOutputSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function extractKeyTerms(input: {
  text: string;
  contractType: ContractType;
  customTerms: string[];
  pageCount: number;
  userId: string;
}): Promise<ExtractionOutput> {
  const requested: RequestedTerm[] = [
    ...TERM_LIBRARY[input.contractType].map((d) => ({ ...d, is_custom: false })),
    ...input.customTerms.map((n) => ({ name: n, description: 'Custom term requested by the user', is_custom: true })),
  ];
  const messages: ChatTurn[] = buildExtractionMessages(input.contractType, requested, input.text);
  const options = { temperature: 0.1, maxTokens: 2000, json: true, userId: input.userId };

  const r1 = await complete({ messages, ...options });
  let promptTokens = r1.promptTokens;
  let completionTokens = r1.completionTokens;
  let parsed = parseOutput(r1.text);

  if (!parsed) {
    const r2 = await complete({
      messages: [
        ...messages,
        { role: 'assistant', content: r1.text },
        {
          role: 'user',
          content: 'Your previous response was not valid JSON matching the schema. Return only the JSON object, no explanation.',
        },
      ],
      ...options,
    });
    promptTokens += r2.promptTokens;
    completionTokens += r2.completionTokens;
    parsed = parseOutput(r2.text);
    if (!parsed) throw INVALID_OUTPUT();
  }

  return {
    detectedType: parsed.detected_type,
    terms: postProcess(parsed, requested, input.text, input.pageCount),
    promptTokens,
    completionTokens,
  };
}

function locateSentence(pages: { page: number; norm: string }[], sentence: string): number | null {
  const target = normaliseForMatch(sentence);
  if (!target) return null;
  const full = pages.find((p) => p.norm.includes(target));
  if (full) return full.page;
  const short = target.slice(0, 80);
  if (short.length < target.length) {
    const partial = pages.find((p) => p.norm.includes(short));
    if (partial) return partial.page;
  }
  return null;
}

export function postProcess(
  parsed: ExtractionModelOutput,
  requested: RequestedTerm[],
  text: string,
  pageCount: number,
): ExtractedTerm[] {
  const byName = new Map<string, ExtractionModelOutput['terms'][number]>();
  for (const t of parsed.terms) {
    const key = normaliseTermName(t.term_name);
    if (!byName.has(key)) byName.set(key, t);
  }
  const pages = splitPages(text).map((p) => ({ page: p.page, norm: normaliseForMatch(p.text) }));

  return requested.map((req, index) => {
    const model = byName.get(normaliseTermName(req.name));
    let value = model?.value?.trim().slice(0, 2000) || null;
    let sourceSentence = model?.source_sentence?.trim().slice(0, 1000) || null;
    let pageNumber = model?.page_number ?? null;
    let score = model?.confidence_score ?? 0;

    if (value === null) {
      pageNumber = null;
      sourceSentence = null;
      score = Math.min(score, 0.3);
    } else if (sourceSentence) {
      const verified = locateSentence(pages, sourceSentence);
      if (verified !== null) {
        pageNumber = verified;
      } else {
        pageNumber = pageNumber !== null && pageNumber >= 1 && pageNumber <= pageCount ? pageNumber : null;
        score = Math.min(score, 0.49);
      }
    } else {
      // A value without any supporting sentence cannot be verified against the document.
      pageNumber = pageNumber !== null && pageNumber >= 1 && pageNumber <= pageCount ? pageNumber : null;
      score = Math.min(score, 0.49);
    }

    if (!value) value = null;
    return {
      term_name: req.name,
      value,
      page_number: pageNumber,
      confidence_score: Math.round(score * 1000) / 1000,
      source_sentence: sourceSentence,
      is_custom: req.is_custom,
      sort_order: index,
    };
  });
}
