import { createClient } from '@supabase/supabase-js'

// SERVER ONLY. Uses the service role key, which bypasses Row Level Security.
// This is the only place SUPABASE_SERVICE_ROLE_KEY is read. It has no 'server-only' import so the
// Netlify scheduled function can reuse it; the runtime guard below stops any browser use.
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() must never run in the browser')
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
