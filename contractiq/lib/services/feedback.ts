import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Feedback } from '@/types/domain';
import { dbError } from './db';

const FEEDBACK_COLUMNS = 'id,rating,comment,updated_at';

export async function upsertFeedback(
  supabase: SupabaseClient,
  userId: string,
  input: { contract_id: string; rating: 'up' | 'down'; comment?: string },
): Promise<Feedback> {
  const { data, error } = await supabase
    .from('user_feedback')
    .upsert(
      { user_id: userId, contract_id: input.contract_id, rating: input.rating, comment: input.comment ?? null },
      { onConflict: 'user_id,contract_id' },
    )
    .select(FEEDBACK_COLUMNS)
    .single();
  if (error) dbError('feedback.upsertFeedback', error.code);
  return data as Feedback;
}

export async function getFeedback(supabase: SupabaseClient, userId: string, contractId: string): Promise<Feedback | null> {
  const { data, error } = await supabase
    .from('user_feedback')
    .select(FEEDBACK_COLUMNS)
    .eq('user_id', userId)
    .eq('contract_id', contractId)
    .maybeSingle();
  if (error) dbError('feedback.getFeedback', error.code);
  return (data as Feedback | null) ?? null;
}
