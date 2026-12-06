import { describe, expect, it } from 'vitest'
import { MetaApiError } from '@/lib/meta/graph'
import { exchangeCode, exchangeLongLived, isShortLived, loginUrl } from '@/lib/meta/oauth'

function fakeFetch(body: unknown, status = 200) {
  const urls: URL[] = []
  const f = (async (input: URL | RequestInfo) => {
    urls.push(new URL(String(input)))
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { f, urls }
}

describe('Facebook Login for Business', () => {
  it('URL de login: config_id em vez de scope, code, override e state', () => {
    const url = new URL(loginUrl({ version: 'v26.0', appId: 'APP', configId: 'CFG', redirectUri: 'https://x.app/api/meta/callback', state: 'S1' }))
    expect(url.origin + url.pathname).toBe('https://www.facebook.com/v26.0/dialog/oauth')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'APP',
      redirect_uri: 'https://x.app/api/meta/callback',
      config_id: 'CFG',
      response_type: 'code',
      override_default_response_type: 'true',
      state: 'S1',
    })
    expect(url.searchParams.has('scope')).toBe(false)
  })

  it('troca o code pelo token com o mesmo redirect_uri', async () => {
    const { f, urls } = fakeFetch({ access_token: 'TOK', token_type: 'bearer' })
    const t = await exchangeCode({ version: 'v26.0', appId: 'APP', appSecret: 'SEC', redirectUri: 'https://x.app/cb', code: 'C' }, f)
    expect(urls[0].pathname).toBe('/v26.0/oauth/access_token')
    expect(Object.fromEntries(urls[0].searchParams)).toEqual({ client_id: 'APP', redirect_uri: 'https://x.app/cb', client_secret: 'SEC', code: 'C' })
    expect(t).toEqual({ accessToken: 'TOK', expiresIn: null })
    expect(isShortLived(t)).toBe(false) // utilizador de sistema: não expira
  })

  it('token de utilizador de curta duração → longa duração', async () => {
    expect(isShortLived({ accessToken: 'x', expiresIn: 5400 })).toBe(true)
    const { f, urls } = fakeFetch({ access_token: 'LONG', expires_in: 5183944 })
    const t = await exchangeLongLived({ version: 'v26.0', appId: 'APP', appSecret: 'SEC', token: 'SHORT' }, f)
    expect(urls[0].searchParams.get('grant_type')).toBe('fb_exchange_token')
    expect(urls[0].searchParams.get('fb_exchange_token')).toBe('SHORT')
    expect(isShortLived(t)).toBe(false)
  })

  it('erro da Meta vira MetaApiError', async () => {
    const { f } = fakeFetch({ error: { message: 'Invalid verification code format.', code: 100 } }, 400)
    await expect(exchangeCode({ version: 'v26.0', appId: 'A', appSecret: 'S', redirectUri: 'r', code: 'bad' }, f)).rejects.toBeInstanceOf(MetaApiError)
  })
})
