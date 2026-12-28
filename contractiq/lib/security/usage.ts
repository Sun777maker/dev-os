import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { ApiError } from '@/lib/utils/api-error';
import { assertAdminConfigured } from '@/lib/utils/env';
import type { Plan } from '@/types/domain';

export const PLAN_QUOTAS: Record<Plan, number | null> = { trial: 5, starter: 10, growth: 40, pro: null };
// trial: lifetime total; paid plans: per calendar month (UTC). null = unlimited.

const PLAN_LABELS: Record<Plan, string> = { trial: 'Trial', starter: 'Starter', growth: 'Growth', pro: 'Pro' };

export function periodMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

function dbFailure(fn: string, code: string | undefined): never {
  console.error(`[db] usage.${fn}:`, code ?? 'unknown');
  throw new ApiError('INTERNAL_ERROR', 'Internal server error', 500);
}

async function getPlan(userId: string): Promise<Plan> {
  const admin = createAdminClient();
  const { data, error } = await admin.from('profiles').select('plan').eq('id', userId).maybeSingle();
  if (error) dbFailure('getPlan', error.code);
  if (data) return (data as { plan: Plan }).plan;
  const { error: insertError } = await admin
    .from('profiles')
    .upsert({ id: userId, email: '' }, { onConflict: 'id', ignoreDuplicates: true });
  if (insertError) dbFailure('createProfile', insertError.code);
  return 'trial';
}

export async function assertWithinQuota(userId: string, contractId: string): Promise<void> {
  assertAdminConfigured();
  const plan = await getPlan(userId);
  const quota = PLAN_QUOTAS[plan];
  if (quota === null) return;

  const admin = createAdminClient();
  const month = periodMonth();

  const { data: existing, error: existingError } = await admin
    .from('analysis_usage')
    .select('id')
    .eq('user_id', userId)
    .eq('contract_id', contractId)
    .eq('period_month', month)
    .maybeSingle();
  if (existingError) dbFailure('existing', existingError.code);
  if (existing) return;

  let query = admin.from('analysis_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (plan !== 'trial') query = query.eq('period_month', month);
  const { count, error } = await query;
  if (error) dbFailure('count', error.code);

  if ((count ?? 0) >= quota) {
    throw new ApiError(
      'USAGE_LIMIT_REACHED',
      plan === 'trial'
        ? `You've used all ${quota} analyses included in your free trial.`
        : `You've used all ${quota} analyses on your ${PLAN_LABELS[plan]} plan this month.`,
      402,
    );
  }
}

export async function recordUsage(userId: string, contractId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from('analysis_usage')
    .upsert(
      { user_id: userId, contract_id: contractId, period_month: periodMonth() },
      { onConflict: 'user_id,contract_id,period_month', ignoreDuplicates: true },
    );
  if (error) console.error('[db] usage.recordUsage:', error.code);
}
