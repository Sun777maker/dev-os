import 'server-only';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { ApiError } from '@/lib/utils/api-error';
import { assertSupabaseConfigured } from '@/lib/utils/env';

export async function requireAuth(): Promise<{ supabase: SupabaseClient; user: User }> {
  assertSupabaseConfigured();
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new ApiError('UNAUTHORIZED', 'Please sign in.', 401);
  return { supabase, user: data.user };
}

/** For server components and pages: returns null instead of throwing. */
export async function getCurrentUser(): Promise<User | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const { data } = await createClient().auth.getUser();
  return data.user ?? null;
}
