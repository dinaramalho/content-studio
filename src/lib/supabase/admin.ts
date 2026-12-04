import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { env } from '@/lib/env'

/** Cliente com a chave secreta: ignora RLS. Usar só em cron e uploads no servidor. */
export function supabaseAdmin() {
  const e = env()
  return createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
