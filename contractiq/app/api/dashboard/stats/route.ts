import { requireAuth } from '@/lib/security/authGuard';
import { getDashboardStats } from '@/lib/services/contracts';
import { handleRoute } from '@/lib/utils/handle-route';

export const dynamic = 'force-dynamic';

export const GET = handleRoute(async () => {
  const { supabase, user } = await requireAuth();
  return Response.json(await getDashboardStats(supabase, user.id));
});
