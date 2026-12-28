import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatMessageRow, ChatSessionRow } from '@/types/database';
import type { ChatMessage } from '@/types/domain';
import { dbError } from './db';

const MESSAGE_COLUMNS = 'id,role,content,cited_pages,created_at';
const SESSION_COLUMNS = 'id,contract_id,user_id,created_at,updated_at';

function mapMessage(row: Pick<ChatMessageRow, 'id' | 'role' | 'content' | 'cited_pages' | 'created_at'>): ChatMessage {
  return { id: row.id, role: row.role, content: row.content, cited_pages: row.cited_pages ?? [], created_at: row.created_at };
}

export async function getSessionForContract(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
): Promise<ChatSessionRow | null> {
  const { data, error } = await supabase
    .from('chat_sessions')
    .select(SESSION_COLUMNS)
    .eq('contract_id', contractId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) dbError('chat.getSessionForContract', error.code);
  return (data as ChatSessionRow | null) ?? null;
}

export async function getOrCreateSession(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
): Promise<ChatSessionRow> {
  const existing = await getSessionForContract(supabase, userId, contractId);
  if (existing) return existing;
  const { data, error } = await supabase
    .from('chat_sessions')
    .insert({ contract_id: contractId, user_id: userId })
    .select(SESSION_COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505') {
      const again = await getSessionForContract(supabase, userId, contractId);
      if (again) return again;
    }
    dbError('chat.getOrCreateSession', error.code);
  }
  return data as ChatSessionRow;
}

export async function listMessages(supabase: SupabaseClient, userId: string, sessionId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('chat_messages')
    .select(MESSAGE_COLUMNS)
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) dbError('chat.listMessages', error.code);
  return ((data ?? []) as ChatMessageRow[]).map(mapMessage);
}

export async function listMessagesForContract(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
): Promise<{ sessionId: string | null; messages: ChatMessage[] }> {
  const session = await getSessionForContract(supabase, userId, contractId);
  if (!session) return { sessionId: null, messages: [] };
  return { sessionId: session.id, messages: await listMessages(supabase, userId, session.id) };
}

/** Newest-first fetch, returned in ascending order. */
export async function listRecentMessages(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  limit: number,
): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('chat_messages')
    .select(MESSAGE_COLUMNS)
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) dbError('chat.listRecentMessages', error.code);
  return ((data ?? []) as ChatMessageRow[]).map(mapMessage).reverse();
}

export async function getTrailingUnansweredUserMessage(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
): Promise<ChatMessage | null> {
  const [latest] = await listRecentMessages(supabase, userId, sessionId, 1);
  return latest && latest.role === 'user' ? latest : null;
}

export async function insertMessage(
  supabase: SupabaseClient,
  msg: {
    session_id: string;
    user_id: string;
    role: 'user' | 'assistant';
    content: string;
    cited_pages?: number[];
    query_type?: 'contract' | 'history' | 'both';
    prompt_tokens?: number;
    completion_tokens?: number;
  },
): Promise<ChatMessage> {
  const { data, error } = await supabase.from('chat_messages').insert(msg).select(MESSAGE_COLUMNS).single();
  if (error) dbError('chat.insertMessage', error.code);
  return mapMessage(data as ChatMessageRow);
}

export async function touchSession(supabase: SupabaseClient, userId: string, sessionId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_sessions')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('user_id', userId);
  if (error) console.error('[db] chat.touchSession:', error.code);
}
