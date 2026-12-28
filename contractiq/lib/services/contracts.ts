import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ContractRow } from '@/types/database';
import type { ContractDetail, ContractListItem, ContractStatus, ContractType, DashboardStats, DetectedType } from '@/types/domain';
import { dbError } from './db';
import { removeUserObject } from './storage';

export { effectiveStatus } from '@/lib/utils/contract-status';

export const CONTRACT_LIST_COLUMNS = 'id,name,contract_type,status,page_count,created_at,updated_at,processed_at';
const CONTRACT_DETAIL_COLUMNS =
  'id,name,original_filename,contract_type,detected_type,status,error_message,page_count,word_count,file_size_bytes,file_path,created_at,processed_at,updated_at';

export async function listContracts(
  supabase: SupabaseClient,
  userId: string,
  opts: { sort: 'created_at' | 'name' | 'contract_type'; order: 'asc' | 'desc' },
): Promise<ContractListItem[]> {
  const { data, error } = await supabase
    .from('contracts')
    .select(CONTRACT_LIST_COLUMNS)
    .eq('user_id', userId)
    .order(opts.sort, { ascending: opts.order === 'asc' })
    .limit(500);
  if (error) dbError('contracts.listContracts', error.code);
  return (data ?? []) as ContractListItem[];
}

export async function getDashboardStats(supabase: SupabaseClient, userId: string): Promise<DashboardStats> {
  const { data, error } = await supabase
    .from('contracts')
    .select('contract_type,status')
    .eq('user_id', userId)
    .limit(5000);
  if (error) dbError('contracts.getDashboardStats', error.code);
  const stats: DashboardStats = {
    total: 0,
    by_type: { NDA: 0, MSA: 0 },
    by_status: { uploaded: 0, processing: 0, completed: 0, error: 0 },
  };
  for (const row of (data ?? []) as { contract_type: ContractType; status: ContractStatus }[]) {
    stats.total += 1;
    stats.by_type[row.contract_type] += 1;
    stats.by_status[row.status] += 1;
  }
  return stats;
}

export interface NewContractInput {
  id: string;
  userId: string;
  name: string;
  originalFilename: string;
  contractType: ContractType;
  text: string;
  pageCount: number;
  wordCount: number;
  tokenEstimate: number;
  filePath: string;
  fileSizeBytes: number;
}

export interface UploadedContract {
  id: string;
  name: string;
  contract_type: ContractType;
  status: ContractStatus;
  page_count: number;
  word_count: number;
  token_estimate: number;
  has_file: boolean;
}

const UPLOADED_COLUMNS = 'id,name,contract_type,status,page_count,word_count,token_estimate,file_path';

function toUploaded(row: Pick<ContractRow, 'id' | 'name' | 'contract_type' | 'status' | 'page_count' | 'word_count' | 'token_estimate' | 'file_path'>): UploadedContract {
  return {
    id: row.id,
    name: row.name,
    contract_type: row.contract_type,
    status: row.status,
    page_count: row.page_count,
    word_count: row.word_count,
    token_estimate: row.token_estimate,
    has_file: !!row.file_path,
  };
}

export async function findUploadedContract(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<UploadedContract | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select(UPLOADED_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.findUploadedContract', error.code);
  return data ? toUploaded(data as ContractRow) : null;
}

/**
 * Contract rows are created and moved through their lifecycle (status, processed_at, token usage)
 * with the service-role client only. Users have no INSERT and only column-limited UPDATE rights on
 * `contracts` (supabase/rls-policies.sql), so they cannot mark a contract completed themselves or
 * store unvalidated text. Every call still filters by the authenticated user's id.
 */
export async function createContract(input: NewContractInput): Promise<UploadedContract | null> {
  const { data, error } = await createAdminClient()
    .from('contracts')
    .insert({
      id: input.id,
      user_id: input.userId,
      name: input.name,
      original_filename: input.originalFilename,
      contract_type: input.contractType,
      status: 'uploaded',
      contract_text: input.text,
      page_count: input.pageCount,
      word_count: input.wordCount,
      token_estimate: input.tokenEstimate,
      file_path: input.filePath,
      file_size_bytes: input.fileSizeBytes,
    })
    .select(UPLOADED_COLUMNS)
    .single();
  if (error) {
    console.error('[db] contracts.createContract:', error.code);
    return null;
  }
  return toUploaded(data as ContractRow);
}

export interface ResumeContract {
  id: string;
  name: string;
  contract_type: ContractType;
  status: ContractStatus;
  page_count: number;
  word_count: number;
}

export async function getContractForResume(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<ResumeContract | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select('id,name,contract_type,status,page_count,word_count')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.getContractForResume', error.code);
  return (data as ResumeContract | null) ?? null;
}

export type ProcessingContract = Pick<ContractRow, 'id' | 'status' | 'contract_type' | 'contract_text' | 'page_count' | 'updated_at'>;

export async function getContractForProcessing(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<ProcessingContract | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select('id,status,contract_type,contract_text,page_count,updated_at')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.getContractForProcessing', error.code);
  return (data as ProcessingContract | null) ?? null;
}

export async function setContractStatus(
  userId: string,
  id: string,
  status: ContractStatus,
  extra: { error_message?: string | null } = {},
): Promise<void> {
  const { error } = await createAdminClient()
    .from('contracts')
    .update({ status, ...extra })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) dbError('contracts.setContractStatus', error.code);
}

/** Returns false when the contract no longer exists (deleted mid-run). */
export async function completeContract(
  userId: string,
  id: string,
  result: { detected_type: DetectedType; prompt_tokens: number; completion_tokens: number; processing_ms: number },
): Promise<{ processed_at: string } | null> {
  const { data, error } = await createAdminClient()
    .from('contracts')
    .update({
      status: 'completed',
      error_message: null,
      processed_at: new Date().toISOString(),
      ...result,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('processed_at');
  if (error) dbError('contracts.completeContract', error.code);
  const row = (data as { processed_at: string }[] | null)?.[0];
  return row ?? null;
}

export interface ContractDetailWithPath {
  detail: ContractDetail;
  filePath: string | null;
}

export async function getContractDetail(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<ContractDetailWithPath | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select(CONTRACT_DETAIL_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.getContractDetail', error.code);
  if (!data) return null;
  const row = data as ContractRow;
  return {
    filePath: row.file_path,
    detail: {
      id: row.id,
      name: row.name,
      original_filename: row.original_filename,
      contract_type: row.contract_type,
      detected_type: row.detected_type,
      status: row.status,
      error_message: row.error_message,
      page_count: row.page_count,
      word_count: row.word_count,
      file_size_bytes: row.file_size_bytes,
      created_at: row.created_at,
      updated_at: row.updated_at,
      processed_at: row.processed_at,
      has_file: !!row.file_path,
    },
  };
}

export async function getContractText(supabase: SupabaseClient, userId: string, id: string): Promise<string> {
  const { data, error } = await supabase
    .from('contracts')
    .select('contract_text')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.getContractText', error.code);
  return (data as { contract_text: string } | null)?.contract_text ?? '';
}

/** Fire-and-forget: refreshes the 90-day retention clock. */
export function touchLastAccessed(supabase: SupabaseClient, userId: string, id: string): void {
  void supabase
    .from('contracts')
    .update({ last_accessed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .then(({ error }) => {
      if (error) console.error('[db] contracts.touchLastAccessed:', error.code);
    });
}

/** Returns false when the contract does not exist for this user. */
export async function deleteContract(supabase: SupabaseClient, userId: string, id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('contracts')
    .select('id,file_path')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('contracts.deleteContract.select', error.code);
  if (!data) return false;
  const row = data as { id: string; file_path: string | null };
  if (row.file_path) await removeUserObject(userId, row.file_path);
  const { error: deleteError } = await supabase.from('contracts').delete().eq('id', id).eq('user_id', userId);
  if (deleteError) dbError('contracts.deleteContract.delete', deleteError.code);
  return true;
}
