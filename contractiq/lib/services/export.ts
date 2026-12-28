import 'server-only';
import { toCsv } from '@/lib/utils/csv';
import { confidencePercent } from '@/lib/utils/format';
import type { KeyTerm } from '@/types/domain';

export function buildKeyTermsCsv(terms: KeyTerm[]): string {
  const header = ['Term', 'Value', 'Page', 'Confidence (%)', 'Edited', 'Original AI value', 'Custom', 'Source sentence'];
  const rows = [...terms]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((t) => [
      t.term_name,
      t.value ?? '',
      t.page_number ?? '',
      confidencePercent(t.confidence_score),
      t.is_edited ? 'Yes' : 'No',
      t.is_edited ? t.original_value ?? '' : '',
      t.is_custom ? 'Yes' : 'No',
      t.source_sentence ?? '',
    ]);
  return toCsv([header, ...rows]);
}
