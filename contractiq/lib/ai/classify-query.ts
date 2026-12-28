export type QueryType = 'contract' | 'history' | 'both';

const HISTORY_CUES =
  /\b(you (said|mentioned|told me)|earlier|previous(ly)?|above|before|last (question|answer)|my (last|previous) question|what did (you|i) (say|ask)|summari[sz]e (our|this) (chat|conversation))\b/i;
const DOC_CUES =
  /\b(clause|section|page|term|agreement|contract|party|parties|liabilit|indemn|terminat|payment|confidential|governing law|jurisdiction|renewal|notice)\w*/i;

export function classifyQuery(q: string): QueryType {
  const h = HISTORY_CUES.test(q);
  const d = DOC_CUES.test(q);
  return h && d ? 'both' : h ? 'history' : 'contract';
}
