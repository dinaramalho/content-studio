import { describe, expect, it } from 'vitest'
import { Graph, MetaApiError } from '@/lib/meta/graph'
import { instagramInsights, publishingLimit, publishInstagram, quotaExhausted } from '@/lib/meta/instagram'
import { debugToken, missingScopes } from '@/lib/meta/tokens'
import { publishFacebook } from '@/lib/meta/facebook'

type Call = { method: string; path: string; params: Record<string, string>; auth: string | null }

function fakeGraph(handler: (c: Call) => unknown) {
  const calls: Call[] = []
  const fetchImpl = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(String(input))
    const params: Record<string, string> = Object.fromEntries(url.searchParams)
    if (init?.body) Object.assign(params, Object.fromEntries(new URLSearchParams(String(init.body))))
    const call: Call = {
      method: init?.method ?? 'GET',
      path: url.pathname.replace(/^\/v\d+\.\d+\//, ''),
      params,
      auth: new Headers(init?.headers).get('authorization'),
    }
    calls.push(call)
    const body = handler(call)
    const status = (body as { __status?: number })?.__status ?? 200
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  const graph = new Graph({ accessToken: 'SYS', version: 'v25.0', fetchImpl, sleep: async () => {} })
  return { graph, calls }
}

describe('Instagram', () => {
  it('publica carrossel: filhos → CAROUSEL → media_publish', async () => {
    let n = 0
    const { graph, calls } = fakeGraph((c) => {
      if (c.method === 'GET' && c.params.fields === 'status_code') return { status_code: 'FINISHED' }
      if (c.method === 'GET' && c.params.fields === 'permalink') return { permalink: 'https://instagram.com/p/x' }
      if (c.path === 'IG/media') return { id: `c${++n}` }
      if (c.path === 'IG/media_publish') return { id: 'M1' }
      throw new Error(`inesperado ${c.method} ${c.path}`)
    })
    const r = await publishInstagram(graph, 'IG', ['https://a/1.jpg', 'https://a/2.jpg', 'https://a/3.jpg'], 'Olá')
    expect(r).toEqual({ mediaId: 'M1', permalink: 'https://instagram.com/p/x' })
    const posts = calls.filter((c) => c.method === 'POST')
    expect(posts.slice(0, 3).every((c) => c.params.is_carousel_item === 'true' && !c.params.caption)).toBe(true)
    expect(posts[3].params).toMatchObject({ media_type: 'CAROUSEL', children: 'c1,c2,c3', caption: 'Olá' })
    expect(posts[4]).toMatchObject({ path: 'IG/media_publish', params: { creation_id: 'c4' } })
    expect(calls.every((c) => c.auth === 'Bearer SYS')).toBe(true)
  })

  it('publica imagem única sem contentor de carrossel', async () => {
    const { graph, calls } = fakeGraph((c) => {
      if (c.method === 'GET') return { status_code: 'FINISHED' }
      return c.path === 'IG/media' ? { id: 'c1' } : { id: 'M2' }
    })
    await publishInstagram(graph, 'IG', ['https://a/1.jpg'], 'Legenda')
    const posts = calls.filter((c) => c.method === 'POST')
    expect(posts).toHaveLength(2)
    expect(posts[0].params).toMatchObject({ image_url: 'https://a/1.jpg', caption: 'Legenda' })
  })

  it('recusa mais de 10 imagens', async () => {
    const { graph } = fakeGraph(() => ({}))
    await expect(publishInstagram(graph, 'IG', Array(11).fill('https://a.jpg'), '')).rejects.toThrow(/10/)
  })

  it('falha se o contentor der ERROR', async () => {
    const { graph } = fakeGraph((c) => (c.method === 'GET' ? { status_code: 'ERROR' } : { id: 'c1' }))
    await expect(publishInstagram(graph, 'IG', ['https://a/1.jpg'], '')).rejects.toBeInstanceOf(MetaApiError)
  })

  it('lê métricas (total_value e values)', async () => {
    const { graph } = fakeGraph(() => ({
      data: [
        { name: 'reach', total_value: { value: 1200 } },
        { name: 'saved', values: [{ value: 40 }] },
        { name: 'shares', total_value: { value: 12 } },
      ],
    }))
    const m = await instagramInsights(graph, 'M1', 'reach,saved,shares')
    expect(m).toMatchObject({ reach: 1200, saves: 40, shares: 12, likes: null })
  })
})

describe('Facebook', () => {
  it('várias fotos: carrega sem publicar e cria post com attached_media, com o token da página', async () => {
    let n = 0
    const { graph, calls } = fakeGraph((c) => {
      if (c.method === 'GET' && c.params.fields === 'access_token') return { access_token: 'PAGE' }
      if (c.method === 'GET') return { permalink_url: 'https://fb.com/p' }
      if (c.path === 'PG/photos') return { id: `f${++n}` }
      if (c.path === 'PG/feed') return { id: 'PG_1' }
      throw new Error('inesperado')
    })
    const r = await publishFacebook(graph, 'PG', ['https://a/1.jpg', 'https://a/2.jpg'], 'Texto')
    expect(r.postId).toBe('PG_1')
    const feed = calls.find((c) => c.path === 'PG/feed')!
    expect(feed.auth).toBe('Bearer PAGE')
    expect(JSON.parse(feed.params['attached_media[1]'])).toEqual({ media_fbid: 'f2' })
    expect(calls.filter((c) => c.path === 'PG/photos').every((c) => c.params.published === 'false')).toBe(true)
  })
})

describe('erros da Graph API', () => {
  it('converte o erro e marca limites como repetíveis', async () => {
    const { graph } = fakeGraph(() => ({ __status: 400, error: { message: 'Limite', code: 4, fbtrace_id: 't' } }))
    const err = (await graph.get('x').catch((e: unknown) => e)) as MetaApiError
    expect(err).toBeInstanceOf(MetaApiError)
    expect(err.retryable).toBe(true)
    const { graph: g2 } = fakeGraph(() => ({ __status: 400, error: { message: 'Permissão', code: 10 } }))
    expect(((await g2.get('x').catch((e: unknown) => e)) as MetaApiError).retryable).toBe(false)
  })
})

describe('Tokens e quota', () => {
  it('debug_token usa o app token como chamador e lê validade, expiração e permissões', async () => {
    const { graph, calls } = fakeGraph(() => ({
      data: { is_valid: true, expires_at: 0, scopes: ['instagram_basic', 'instagram_content_publish'] },
    }))
    const r = await debugToken(graph, 'USER_TOKEN', 'APP|SECRET')
    expect(calls[0].path).toBe('debug_token')
    expect(calls[0].params.input_token).toBe('USER_TOKEN')
    expect(calls[0].auth).toBe('Bearer APP|SECRET')
    expect(r).toMatchObject({ valid: true, expiresAt: null, error: null })
    expect(missingScopes('instagram', r.scopes)).toEqual([])
  })

  it('debug_token: token inválido ou já expirado não é válido', async () => {
    const invalid = fakeGraph(() => ({ data: { is_valid: false, error: { message: 'Session has expired' } } }))
    expect(await debugToken(invalid.graph, 'T', 'A')).toMatchObject({ valid: false, error: 'Session has expired' })
    const past = Math.floor(Date.now() / 1000) - 60
    const expired = fakeGraph(() => ({ data: { is_valid: true, expires_at: past } }))
    expect((await debugToken(expired.graph, 'T', 'A')).valid).toBe(false)
  })

  it('content_publishing_limit: lê a quota da API e só bloqueia quando está esgotada', async () => {
    const { graph, calls } = fakeGraph(() => ({ data: [{ quota_usage: 50, config: { quota_total: 50, quota_duration: 86400 } }] }))
    const limit = await publishingLimit(graph, 'IG')
    expect(calls[0].path).toBe('IG/content_publishing_limit')
    expect(limit).toEqual({ usage: 50, total: 50, durationSeconds: 86400 })
    expect(quotaExhausted(limit)).toBe(true)
    expect(quotaExhausted({ usage: 3, total: 50, durationSeconds: 86400 })).toBe(false)
  })

  it('content_publishing_limit vazio fica "sem dados" e não bloqueia', async () => {
    const { graph } = fakeGraph(() => ({ data: [] }))
    const limit = await publishingLimit(graph, 'IG')
    expect(limit).toEqual({ usage: null, total: null, durationSeconds: null })
    expect(quotaExhausted(limit)).toBe(false)
  })

  it('Facebook com token de Página guardado não pede o token à Meta', async () => {
    const { graph, calls } = fakeGraph((c) => (c.path === 'PG/photos' ? { id: 'P1', post_id: 'PG_1' } : { permalink_url: 'https://fb/p' }))
    await publishFacebook(graph, 'PG', ['https://a/1.jpg'], 'Olá', 'PAGE_TOKEN')
    expect(calls.some((c) => c.params.fields === 'access_token')).toBe(false)
    expect(calls[0].auth).toBe('Bearer PAGE_TOKEN')
  })
})
