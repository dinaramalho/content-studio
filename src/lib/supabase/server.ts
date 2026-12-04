import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { env } from '@/lib/env'

/** Cliente Supabase com a sessão da utilizadora (respeita RLS). */
export async function supabaseServer() {
  const cookieStore = await cookies()
  const e = env()
  return createServerClient(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Chamado a partir de um Server Component: o proxy trata de renovar a sessão.
        }
      },
    },
  })
}

/** Devolve o utilizador autenticado ou lança erro (para Server Actions). */
export async function requireUser() {
  const supabase = await supabaseServer()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new Error('Sessão expirada. Volta a entrar.')
  return { supabase, user: data.user }
}
