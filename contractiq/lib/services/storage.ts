import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

export const CONTRACTS_BUCKET = 'contracts';

export async function createSignedPdfUrl(supabase: SupabaseClient, filePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(CONTRACTS_BUCKET).createSignedUrl(filePath, 3600);
  if (error || !data?.signedUrl) {
    console.error('[storage] sign failed');
    return null;
  }
  return data.signedUrl;
}

/** Removes an object from the user's own folder. Never deletes outside `${userId}/`. */
export async function removeUserObject(userId: string, path: string): Promise<void> {
  if (!path.startsWith(`${userId}/`)) {
    console.error('[storage] refused removal outside user folder');
    return;
  }
  const { error } = await createAdminClient().storage.from(CONTRACTS_BUCKET).remove([path]);
  if (error) console.error(`[storage] orphan object left in ${path.split('/').slice(0, 2).join('/')}/ (remove failed)`);
}
