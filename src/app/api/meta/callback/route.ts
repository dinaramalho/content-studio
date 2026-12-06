import { NextResponse, type NextRequest } from 'next/server'
import { connectWithToken, describePages } from '@/lib/accounts'
import { env } from '@/lib/env'
import { exchangeCode, exchangeLongLived, isShortLived } from '@/lib/meta/oauth'
import { backToBrand, callbackUrl, sameState, STATE_COOKIE } from '@/lib/meta-login'
import { requireUser } from '@/lib/supabase/server'

/** Regresso do Facebook Login for Business: valida o state, troca o code por token e liga as contas. */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin
  const params = request.nextUrl.searchParams
  const saved = request.cookies.get(STATE_COOKIE)?.value ?? ''
  const [savedState = '', brandId = ''] = saved.split('.')

  const finish = (kind: 'ok' | 'erro', message: string) => {
    const res = NextResponse.redirect(backToBrand(origin, kind, message))
    res.cookies.set(STATE_COOKIE, '', { path: '/api/meta', maxAge: 0 })
    return res
  }

  if (params.get('error')) {
    return finish('erro', params.get('error_description') ?? 'O login na Meta foi cancelado.')
  }
  const state = params.get('state') ?? ''
  const code = params.get('code') ?? ''
  if (!savedState || !state || !sameState(state, savedState)) {
    return finish('erro', 'O pedido de login expirou ou não é válido. Tenta outra vez.')
  }
  if (!code) return finish('erro', 'A Meta não devolveu o código de autorização.')

  try {
    const { supabase } = await requireUser()
    const { data: brand } = await supabase.from('brands').select('id, owner_id, ig_user_id, fb_page_id').eq('id', brandId).maybeSingle()
    if (!brand) return finish('erro', 'Marca não encontrada.')

    const e = env()
    if (!e.META_APP_ID || !e.META_APP_SECRET) return finish('erro', 'Faltam META_APP_ID e META_APP_SECRET no servidor.')
    const app = { version: e.META_GRAPH_VERSION, appId: e.META_APP_ID, appSecret: e.META_APP_SECRET }
    let token = await exchangeCode({ ...app, redirectUri: callbackUrl(origin), code })
    // Configuração com token de utilizador: troca pelo de longa duração. O de utilizador de sistema não expira.
    if (isShortLived(token)) token = await exchangeLongLived({ ...app, token: token.accessToken })

    const { connected, pages } = await connectWithToken(brand, token.accessToken)
    if (connected.length === 0) {
      return finish('erro', `O login tem acesso a várias Páginas. Preenche o ID da Página ou do Instagram desta marca, guarda e volta a ligar.\n${describePages(pages)}`)
    }
    return finish('ok', `Ligado: ${connected.join(' · ')}`)
  } catch (err) {
    return finish('erro', `Meta: ${err instanceof Error ? err.message : String(err)}`)
  }
}
