import { MetaApiError } from './graph'

/**
 * Facebook Login for Business, fluxo manual (servidor).
 * https://developers.facebook.com/docs/facebook-login/facebook-login-for-business/
 * https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow/
 *
 * As permissões vêm da configuração (config_id), não de `scope`. Com configuração de utilizador de
 * sistema a Meta exige response_type=code e override_default_response_type=true.
 */

export type LoginParams = { version: string; appId: string; configId: string; redirectUri: string; state: string }

export function loginUrl(p: LoginParams): string {
  const url = new URL(`https://www.facebook.com/${p.version}/dialog/oauth`)
  url.searchParams.set('client_id', p.appId)
  url.searchParams.set('redirect_uri', p.redirectUri)
  url.searchParams.set('config_id', p.configId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('override_default_response_type', 'true')
  url.searchParams.set('state', p.state)
  return url.toString()
}

export type OAuthToken = { accessToken: string; expiresIn: number | null }

type Fetch = typeof fetch

async function tokenRequest(version: string, params: Record<string, string>, fetchImpl: Fetch): Promise<OAuthToken> {
  const url = new URL(`https://graph.facebook.com/${version}/oauth/access_token`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetchImpl(url)
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string
    expires_in?: number
    error?: { message?: string; code?: number; error_subcode?: number; fbtrace_id?: string }
  }
  if (!res.ok || json.error || !json.access_token) {
    throw new MetaApiError(json.error?.message ?? `A Meta não devolveu token (HTTP ${res.status}).`, res.status, json.error?.code, json.error?.error_subcode, json.error?.fbtrace_id)
  }
  return { accessToken: json.access_token, expiresIn: typeof json.expires_in === 'number' && json.expires_in > 0 ? json.expires_in : null }
}

/** Troca o `code` do callback por um token. O redirect_uri tem de ser igual ao do pedido de login. */
export function exchangeCode(
  p: { version: string; appId: string; appSecret: string; redirectUri: string; code: string },
  fetchImpl: Fetch = fetch,
): Promise<OAuthToken> {
  return tokenRequest(p.version, { client_id: p.appId, redirect_uri: p.redirectUri, client_secret: p.appSecret, code: p.code }, fetchImpl)
}

/** Token de utilizador de curta duração → longa duração (~60 dias). Não se aplica a utilizador de sistema. */
export function exchangeLongLived(
  p: { version: string; appId: string; appSecret: string; token: string },
  fetchImpl: Fetch = fetch,
): Promise<OAuthToken> {
  return tokenRequest(p.version, { grant_type: 'fb_exchange_token', client_id: p.appId, client_secret: p.appSecret, fb_exchange_token: p.token }, fetchImpl)
}

/** Token de utilizador de sistema não expira (expires_in ausente); um de utilizador de curta duração dura 1–2 h. */
export function isShortLived(t: OAuthToken): boolean {
  return t.expiresIn !== null && t.expiresIn < 7 * 86_400
}
