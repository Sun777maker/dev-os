import { createClient } from '@/lib/supabase/server';
import { handleRoute } from '@/lib/utils/handle-route';

export const dynamic = 'force-dynamic';

export const POST = handleRoute(async () => {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.auth.signOut();
  }
  return Response.json({ success: true });
});
