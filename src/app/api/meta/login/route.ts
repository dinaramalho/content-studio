import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { env } from '@/lib/env'
import { loginUrl } from '@/lib/meta/oauth'
import { backToBrand, callbackUrl, STATE_COOKIE, STATE_MAX_AGE } from '@/lib/meta-login'
import { requireUser } from '@/lib/supabase/server'

/** Começa o Facebook Login for Business para a marca indicada (o proxy já exige sessão). */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin
  const e = env()
  if (!e.META_APP_ID || !e.META_APP_SECRET || !e.META_LOGIN_CONFIG_ID) {
    return NextResponse.redirect(backToBrand(origin, 'erro', 'Faltam META_APP_ID, META_APP_SECRET ou META_LOGIN_CONFIG_ID no servidor.'))
  }

  const { supabase } = await requireUser()
  const brandId = request.nextUrl.searchParams.get('brand_id') ?? ''
  // RLS: só encontra a marca se for da utilizadora com sessão.
  const { data: brand } = await supabase.from('brands').select('id').eq('id', brandId).maybeSingle()
  if (!brand) return NextResponse.redirect(backToBrand(origin, 'erro', 'Marca não encontrada.'))

  const state = randomBytes(24).toString('base64url')
  const res = NextResponse.redirect(
    loginUrl({ version: e.META_GRAPH_VERSION, appId: e.META_APP_ID, configId: e.META_LOGIN_CONFIG_ID, redirectUri: callbackUrl(origin), state }),
  )
  res.cookies.set(STATE_COOKIE, `${state}.${brand.id}`, {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax', // o regresso da Meta é uma navegação de topo (GET), por isso o cookie vai
    path: '/api/meta',
    maxAge: STATE_MAX_AGE,
  })
  return res
}
