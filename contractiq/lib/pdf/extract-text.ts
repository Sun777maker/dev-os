import 'server-only';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import { ApiError } from '@/lib/utils/api-error';
import { MAX_PAGES } from '@/lib/security/tokenLimiter';
import { joinPages } from './page-markers';

interface TextItem {
  str: string;
  transform: number[];
}
interface PageData {
  pageIndex: number;
  getTextContent: (o: object) => Promise<{ items: TextItem[] }>;
}
export interface ExtractResult {
  text: string;
  pages: string[];
  pageCount: number;
  wordCount: number;
  tokenEstimate: number;
}

function normalisePage(t: string): string {
  return t
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractText(buffer: Buffer): Promise<ExtractResult> {
  const pages: string[] = [];
  try {
    const options = {
      max: MAX_PAGES + 1, // stop early on oversize documents
      pagerender: async (pageData: PageData) => {
        const content = await pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
        let lastY: number | undefined;
        let text = '';
        for (const item of content.items) {
          const y = item.transform[5];
          text +=
            lastY === undefined || lastY === y
              ? (text && !text.endsWith(' ') ? ' ' : '') + item.str
              : '\n' + item.str;
          lastY = y;
        }
        pages[pageData.pageIndex] = normalisePage(text);
        return text;
      },
    };
    const result = await pdf(buffer, options as unknown as Parameters<typeof pdf>[1]);
    const pageCount = result.numpages;
    const cleanPages = Array.from({ length: Math.min(pageCount, MAX_PAGES + 1) }, (_, i) => pages[i] ?? '');
    const text = joinPages(cleanPages);
    const wordCount = cleanPages.join(' ').split(/\s+/).filter(Boolean).length;
    return { text, pages: cleanPages, pageCount, wordCount, tokenEstimate: Math.ceil(text.length / 4) };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = err instanceof Error ? err.message : '';
    throw new ApiError(
      'PDF_PARSE_FAILED',
      /password/i.test(msg)
        ? 'This PDF is password-protected. Remove the password and upload again.'
        : "We couldn't read this PDF. It may be damaged or password-protected.",
      422,
    );
  }
}
