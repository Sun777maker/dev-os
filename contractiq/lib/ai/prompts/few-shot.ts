import 'server-only';
import type { ContractType } from '@/types/domain';

interface FewShotTerm {
  term_name: string;
  value: string | null;
  page_number: number | null;
  confidence_score: number;
  source_sentence: string | null;
}
interface FewShotExample {
  type: ContractType;
  excerpt: string;
  terms: FewShotTerm[];
}

// Synthetic examples written for this product.
const EXAMPLES: FewShotExample[] = [
  {
    type: 'NDA',
    excerpt:
      '[PAGE 1]\nThis Mutual Non-Disclosure Agreement is entered into as of March 3, 2025 by Acme Robotics, Inc. and Blue Harbor Analytics LLC.',
    terms: [
      {
        term_name: 'Parties',
        value: 'Acme Robotics, Inc. and Blue Harbor Analytics LLC',
        page_number: 1,
        confidence_score: 0.95,
        source_sentence:
          'This Mutual Non-Disclosure Agreement is entered into as of March 3, 2025 by Acme Robotics, Inc. and Blue Harbor Analytics LLC.',
      },
      {
        term_name: 'Effective Date',
        value: 'March 3, 2025',
        page_number: 1,
        confidence_score: 0.95,
        source_sentence:
          'This Mutual Non-Disclosure Agreement is entered into as of March 3, 2025 by Acme Robotics, Inc. and Blue Harbor Analytics LLC.',
      },
    ],
  },
  {
    type: 'NDA',
    excerpt:
      '[PAGE 2]\nThe obligations of confidentiality shall survive for three (3) years following termination of this Agreement.',
    terms: [
      {
        term_name: 'Term & Duration',
        value: 'Confidentiality obligations survive 3 years after termination',
        page_number: 2,
        confidence_score: 0.85,
        source_sentence:
          'The obligations of confidentiality shall survive for three (3) years following termination of this Agreement.',
      },
    ],
  },
  {
    type: 'NDA',
    excerpt: '[PAGE 3]\nThis Agreement shall be governed by the laws of the State of Delaware.',
    terms: [
      {
        term_name: 'Governing Law',
        value: 'State of Delaware',
        page_number: 3,
        confidence_score: 0.95,
        source_sentence: 'This Agreement shall be governed by the laws of the State of Delaware.',
      },
      { term_name: 'Non-Solicitation', value: null, page_number: null, confidence_score: 0.1, source_sentence: null },
    ],
  },
  {
    type: 'MSA',
    excerpt: '[PAGE 4]\nClient shall pay all undisputed invoices within forty-five (45) days of receipt.',
    terms: [
      {
        term_name: 'Payment Terms',
        value: 'Net 45: undisputed invoices due within 45 days of receipt',
        page_number: 4,
        confidence_score: 0.9,
        source_sentence: 'Client shall pay all undisputed invoices within forty-five (45) days of receipt.',
      },
    ],
  },
  {
    type: 'MSA',
    excerpt:
      "[PAGE 6]\nIn no event shall either party's aggregate liability exceed the fees paid in the twelve (12) months preceding the claim.",
    terms: [
      {
        term_name: 'Liability Cap',
        value: 'Aggregate liability capped at fees paid in the prior 12 months',
        page_number: 6,
        confidence_score: 0.9,
        source_sentence:
          "In no event shall either party's aggregate liability exceed the fees paid in the twelve (12) months preceding the claim.",
      },
    ],
  },
  {
    type: 'MSA',
    excerpt:
      "[PAGE 7]\nEither party may terminate this Agreement for convenience upon sixty (60) days' prior written notice.",
    terms: [
      {
        term_name: 'Termination Clause',
        value: "Either party may terminate for convenience with 60 days' written notice",
        page_number: 7,
        confidence_score: 0.85,
        source_sentence:
          "Either party may terminate this Agreement for convenience upon sixty (60) days' prior written notice.",
      },
      {
        term_name: 'Notice Period',
        value: "60 days' prior written notice for termination",
        page_number: 7,
        confidence_score: 0.7,
        source_sentence:
          "Either party may terminate this Agreement for convenience upon sixty (60) days' prior written notice.",
      },
    ],
  },
];

export function renderFewShot(): string {
  return EXAMPLES.map(
    (ex, i) => `Example ${i + 1} (${ex.type}):\nExcerpt:\n${ex.excerpt}\nOutput terms:\n${JSON.stringify(ex.terms)}`,
  ).join('\n\n');
}
