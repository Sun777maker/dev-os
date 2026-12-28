import 'server-only';
import { z } from 'zod';

const confidence = z.preprocess(
  (v) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && n > 1 && n <= 100 ? n / 100 : n;
  },
  z.number().min(0).max(1),
);

export const extractionOutputSchema = z.object({
  detected_type: z.enum(['NDA', 'MSA', 'OTHER']).catch('OTHER'),
  terms: z
    .array(
      z.object({
        term_name: z.string().min(1),
        value: z.string().nullable().catch(null),
        page_number: z.number().int().nullable().catch(null),
        confidence_score: confidence.catch(0),
        source_sentence: z.string().nullable().catch(null),
      }),
    )
    .min(1),
});

export type ExtractionModelOutput = z.infer<typeof extractionOutputSchema>;
