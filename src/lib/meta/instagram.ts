import { Graph, MetaApiError } from './graph'

/**
 * Publicação no Instagram via Content Publishing API.
 * - Imagens têm de ser JPEG em URL público.
 * - Carrossel: 2 a 10 imagens → contentores filhos → contentor CAROUSEL → media_publish.
 */

export const IG_CAROUSEL_MIN = 2
export const IG_CAROUSEL_MAX = 10

type IdResponse = { id: string }

async function waitUntilReady(graph: Graph, containerId: string, maxChecks = 10, intervalMs = 3000) {
  for (let i = 0; i < maxChecks; i++) {
    const { status_code } = await graph.get<{ status_code?: string }>(containerId, { fields: 'status_code' })
    if (!status_code || status_code === 'FINISHED') return
    if (status_code === 'ERROR' || status_code === 'EXPIRED') {
      throw new MetaApiError(`O Instagram rejeitou o contentor ${containerId} (${status_code}).`, 400)
    }
    await graph.sleep(intervalMs)
  }
  throw new MetaApiError(`O contentor ${containerId} não ficou pronto a tempo.`, 504, 2)
}

export type PublishingLimit = { usage: number | null; total: number | null; durationSeconds: number | null }

/**
 * Quota de publicação da conta (GET /{ig-user-id}/content_publishing_limit). Não se fixa o limite no
 * código: lê-se sempre da API. Campo ausente fica null ("sem dados"), nunca 0.
 */
export async function publishingLimit(graph: Graph, igUserId: string): Promise<PublishingLimit> {
  const res = await graph.get<{ data?: { quota_usage?: number; config?: { quota_total?: number; quota_duration?: number } }[] }>(
    `${igUserId}/content_publishing_limit`,
    { fields: 'quota_usage,config' },
  )
  const row = res.data?.[0]
  const num = (v: unknown) => (typeof v === 'number' ? v : null)
  return { usage: num(row?.quota_usage), total: num(row?.config?.quota_total), durationSeconds: num(row?.config?.quota_duration) }
}

/** true só quando a API diz claramente que a quota está esgotada. */
export function quotaExhausted(limit: PublishingLimit): boolean {
  return limit.usage !== null && limit.total !== null && limit.usage >= limit.total
}

export async function publishInstagram(
  graph: Graph,
  igUserId: string,
  imageUrls: string[],
  caption: string,
): Promise<{ mediaId: string; permalink: string | null }> {
  if (imageUrls.length === 0) throw new Error('Não há imagens para publicar.')
  if (imageUrls.length > IG_CAROUSEL_MAX) throw new Error(`O Instagram aceita no máximo ${IG_CAROUSEL_MAX} imagens por carrossel.`)

  let creationId: string
  if (imageUrls.length === 1) {
    const { id } = await graph.post<IdResponse>(`${igUserId}/media`, { image_url: imageUrls[0], caption })
    creationId = id
  } else {
    const children: string[] = []
    for (const url of imageUrls) {
      const { id } = await graph.post<IdResponse>(`${igUserId}/media`, { image_url: url, is_carousel_item: true })
      children.push(id)
    }
    for (const child of children) await waitUntilReady(graph, child)
    const { id } = await graph.post<IdResponse>(`${igUserId}/media`, {
      media_type: 'CAROUSEL',
      children: children.join(','),
      caption,
    })
    creationId = id
  }

  await waitUntilReady(graph, creationId)
  const { id: mediaId } = await graph.post<IdResponse>(`${igUserId}/media_publish`, { creation_id: creationId })

  let permalink: string | null = null
  try {
    permalink = (await graph.get<{ permalink?: string }>(mediaId, { fields: 'permalink' })).permalink ?? null
  } catch {
    // O post foi publicado; o permalink é só conveniência.
  }
  return { mediaId, permalink }
}

export type IgMetrics = {
  reach: number | null
  likes: number | null
  comments: number | null
  saves: number | null
  shares: number | null
  interactions: number | null
  raw: Record<string, number>
}

/** Lê as métricas de um post. A lista de métricas é configurável (a Meta muda-as com frequência). */
export async function instagramInsights(graph: Graph, mediaId: string, metrics: string): Promise<IgMetrics> {
  const res = await graph.get<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
    `${mediaId}/insights`,
    { metric: metrics },
  )
  const raw: Record<string, number> = {}
  for (const m of res.data ?? []) {
    const v = m.total_value?.value ?? m.values?.[0]?.value
    if (typeof v === 'number') raw[m.name] = v
  }
  const pick = (k: string) => (k in raw ? raw[k] : null)
  return {
    reach: pick('reach'),
    likes: pick('likes'),
    comments: pick('comments'),
    saves: pick('saved'),
    shares: pick('shares'),
    interactions: pick('total_interactions'),
    raw,
  }
}
