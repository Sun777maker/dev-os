import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '@/lib/utils/api-error';
import type { ChatSessionRow, ContractRow } from '@/types/database';

function dbFailure(fn: string, code: string | undefined): never {
  console.error(`[db] chatSecurity.${fn}:`, code ?? 'unknown');
  throw new ApiError('INTERNAL_ERROR', 'Internal server error', 500);
}

export async function verifyContractOwnership(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
  columns = 'id,user_id,status,contract_text,page_count,name',
): Promise<ContractRow> {
  const { data, error } = await supabase
    .from('contracts')
    .select(columns)
    .eq('id', contractId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbFailure('verifyContractOwnership', error.code);
  if (!data) throw new ApiError('NOT_FOUND', 'Not found', 404);
  return data as unknown as ContractRow;
}

export async function verifySessionOwnership(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
): Promise<ChatSessionRow> {
  const { data, error } = await supabase
    .from('chat_sessions')
    .select('id,contract_id,user_id,created_at,updated_at')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbFailure('verifySessionOwnership', error.code);
  if (!data) throw new ApiError('NOT_FOUND', 'Not found', 404);
  return data as ChatSessionRow;
}
