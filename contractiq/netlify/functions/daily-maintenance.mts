import { createAdminClient } from '../../lib/supabase/admin';

export default async () => {
  // Service role via the single admin factory: this job runs without a user session.
  const supabase = createAdminClient();
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  // 1) Purge PDFs not accessed for 90 days (text and terms remain until the user deletes the contract)
  const { data: stale, error } = await supabase
    .from('contracts')
    .select('id, file_path')
    .not('file_path', 'is', null)
    .lt('last_accessed_at', cutoff)
    .limit(500);
  if (error) {
    console.error('[maintenance] select failed', error.code);
    return new Response('error', { status: 500 });
  }
  let purged = 0;
  for (const row of stale ?? []) {
    const { error: rmErr } = await supabase.storage.from('contracts').remove([row.file_path as string]);
    if (rmErr) {
      console.error('[maintenance] remove failed', row.id);
      continue;
    }
    await supabase.from('contracts').update({ file_path: null }).eq('id', row.id);
    purged++;
  }

  // 2) Housekeeping: rate-limit events older than 2 days
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  await supabase.from('rate_limit_events').delete().lt('created_at', twoDaysAgo);
  await supabase.from('auth_rate_limit_events').delete().lt('created_at', twoDaysAgo);

  console.log(`[maintenance] purged ${purged} files`);
  return new Response('ok');
};

export const config = { schedule: '@daily' };
