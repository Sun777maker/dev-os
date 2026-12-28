import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExtractedTerm } from '@/lib/ai/extract';
import type { KeyTermRow } from '@/types/database';
import type { KeyTerm } from '@/types/domain';
import { dbError } from './db';

export const KEY_TERM_COLUMNS =
  'id,term_name,value,original_value,page_number,confidence_score,source_sentence,is_custom,is_edited,edited_at,sort_order';

export function mapKeyTerm(row: Pick<KeyTermRow, 'id' | 'term_name' | 'value' | 'original_value' | 'page_number' | 'confidence_score' | 'source_sentence' | 'is_custom' | 'is_edited' | 'edited_at' | 'sort_order'>): KeyTerm {
  return {
    id: row.id,
    term_name: row.term_name,
    value: row.value,
    original_value: row.original_value,
    page_number: row.page_number,
    confidence_score: Number(row.confidence_score),
    source_sentence: row.source_sentence,
    is_custom: row.is_custom,
    is_edited: row.is_edited,
    edited_at: row.edited_at,
    sort_order: row.sort_order,
  };
}

export async function listKeyTerms(supabase: SupabaseClient, userId: string, contractId: string): Promise<KeyTerm[]> {
  const { data, error } = await supabase
    .from('key_terms')
    .select(KEY_TERM_COLUMNS)
    .eq('contract_id', contractId)
    .eq('user_id', userId)
    .order('sort_order', { ascending: true });
  if (error) dbError('keyTerms.listKeyTerms', error.code);
  return ((data ?? []) as KeyTermRow[]).map(mapKeyTerm);
}

export async function replaceKeyTerms(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
  terms: ExtractedTerm[],
): Promise<void> {
  const { error: deleteError } = await supabase
    .from('key_terms')
    .delete()
    .eq('contract_id', contractId)
    .eq('user_id', userId);
  if (deleteError) dbError('keyTerms.replaceKeyTerms.delete', deleteError.code);

  const rows = terms.map((t) => ({
    contract_id: contractId,
    user_id: userId,
    term_name: t.term_name,
    value: t.value,
    original_value: null,
    page_number: t.page_number,
    confidence_score: t.confidence_score,
    source_sentence: t.source_sentence,
    is_custom: t.is_custom,
    is_edited: false,
    edited_at: null,
    sort_order: t.sort_order,
  }));
  const { error } = await supabase.from('key_terms').insert(rows);
  if (error) dbError('keyTerms.replaceKeyTerms.insert', error.code);
}

/** Returns null when the term does not exist for this user. */
export async function updateKeyTermValue(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  value: string,
): Promise<KeyTerm | null> {
  const { data: current, error } = await supabase
    .from('key_terms')
    .select(KEY_TERM_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('keyTerms.updateKeyTermValue.select', error.code);
  if (!current) return null;
  const row = current as KeyTermRow;
  if (row.value === value) return mapKeyTerm(row);

  const { data, error: updateError } = await supabase
    .from('key_terms')
    .update({
      value,
      original_value: row.is_edited ? row.original_value : row.value,
      is_edited: true,
      edited_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select(KEY_TERM_COLUMNS)
    .single();
  if (updateError) dbError('keyTerms.updateKeyTermValue.update', updateError.code);
  return mapKeyTerm(data as KeyTermRow);
}
