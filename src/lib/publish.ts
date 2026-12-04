import 'server-only'
import { env } from '@/lib/env'
import { Graph, MetaApiError } from '@/lib/meta/graph'
import { instagramInsights, publishInstagram } from '@/lib/meta/instagram'
import { publishFacebook } from '@/lib/meta/facebook'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { buildCaption, type Brand, type ContentItem, type Publication } from '@/lib/types'

const MAX_ATTEMPTS = 3

export function graph(): Graph {
  const e = env()
  return new Graph({ accessToken: e.META_ACCESS_TOKEN, version: e.META_GRAPH_VERSION })
}

/** Atualiza o estado do conteúdo com base no estado das suas publicações. */
async function syncContentStatus(contentItemId: string) {
  const admin = supabaseAdmin()
  const { data: pubs } = await admin.from('publications').select('status').eq('content_item_id', contentItemId)
  const statuses = (pubs ?? []).map((p) => p.status as Publication['status']).filter((s) => s !== 'cancelled')
  if (statuses.length === 0) return
  let status: ContentItem['status'] = 'scheduled'
  if (statuses.every((s) => s === 'published')) status = 'published'
  else if (statuses.some((s) => s === 'failed') && !statuses.some((s) => s === 'scheduled' || s === 'publishing')) {
    status = statuses.some((s) => s === 'published') ? 'published' : 'failed'
  }
  await admin.from('content_items').update({ status }).eq('id', contentItemId)
}

export type PublishResult = { id: string; platform: string; ok: boolean; error?: string }

export async function publishOne(pub: Publication, g = graph()): Promise<PublishResult> {
  const admin = supabaseAdmin()
  const { data: item, error: itemErr } = await admin
    .from('content_items')
    .select('*, brand:brands(*)')
    .eq('id', pub.content_item_id)
    .single<ContentItem & { brand: Brand }>()

  const fail = async (message: string, retry: boolean) => {
    const giveUp = !retry || pub.attempts >= MAX_ATTEMPTS
    await admin
      .from('publications')
      .update({
        status: giveUp ? 'failed' : 'scheduled',
        // nova tentativa daqui a 10 min × n.º de tentativas
        scheduled_at: giveUp ? pub.scheduled_at : new Date(Date.now() + 10 * 60_000 * pub.attempts).toISOString(),
        last_error: message,
        locked_at: null,
      })
      .eq('id', pub.id)
    await syncContentStatus(pub.content_item_id)
    return { id: pub.id, platform: pub.platform, ok: false, error: message }
  }

  if (itemErr || !item) return fail(`Conteúdo não encontrado: ${itemErr?.message ?? ''}`, false)
  if (item.asset_urls.length === 0) return fail('O conteúdo não tem imagens renderizadas.', false)

  const caption = buildCaption(item.caption, item.hashtags)
  try {
    let externalId: string
    let permalink: string | null
    if (pub.platform === 'instagram') {
      if (!item.brand.ig_user_id) return fail('A marca não tem o ID da conta de Instagram configurado.', false)
      const r = await publishInstagram(g, item.brand.ig_user_id, item.asset_urls, caption)
      externalId = r.mediaId
      permalink = r.permalink
    } else {
      if (!item.brand.fb_page_id) return fail('A marca não tem o ID da página de Facebook configurado.', false)
      const r = await publishFacebook(g, item.brand.fb_page_id, item.asset_urls, caption)
      externalId = r.postId
      permalink = r.permalink
    }

    await admin
      .from('publications')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
        external_id: externalId,
        permalink,
        last_error: null,
        locked_at: null,
      })
      .eq('id', pub.id)
    await syncContentStatus(pub.content_item_id)
    return { id: pub.id, platform: pub.platform, ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const retry = err instanceof MetaApiError ? err.retryable : true
    return fail(message, retry)
  }
}

/** Chamado pelo cron: publica o que está devido. */
export async function publishDue(maxRows = 5): Promise<PublishResult[]> {
  const admin = supabaseAdmin()
  const { data, error } = await admin.rpc('claim_due_publications', { max_rows: maxRows })
  if (error) throw new Error(`Erro ao reservar publicações: ${error.message}`)
  const g = graph()
  const results: PublishResult[] = []
  for (const pub of (data ?? []) as Publication[]) results.push(await publishOne(pub, g))
  return results
}

/**
 * Chamado pelo cron: lê métricas do Instagram dos posts dos últimos 30 dias,
 * no máximo uma vez a cada ~20 h por post (e só depois de 20 h publicado).
 */
export async function collectMetrics(limit = 25): Promise<{ collected: number; errors: string[] }> {
  const admin = supabaseAdmin()
  const now = Date.now()
  const since = new Date(now - 30 * 86_400_000).toISOString()
  const staleBefore = new Date(now - 20 * 3_600_000).toISOString()

  const { data: pubs, error } = await admin
    .from('publications')
    .select('*')
    .eq('status', 'published')
    .eq('platform', 'instagram')
    .gte('published_at', since)
    .lte('published_at', staleBefore)
    .or(`last_metrics_at.is.null,last_metrics_at.lt."${staleBefore}"`)
    .order('last_metrics_at', { ascending: true, nullsFirst: true })
    .limit(limit)
  if (error) throw new Error(error.message)

  const g = graph()
  const metricsList = env().META_IG_METRICS
  const errors: string[] = []
  let collected = 0
  for (const pub of (pubs ?? []) as Publication[]) {
    if (!pub.external_id) continue
    try {
      const m = await instagramInsights(g, pub.external_id, metricsList)
      await admin.from('metrics').insert({
        owner_id: pub.owner_id,
        publication_id: pub.id,
        reach: m.reach,
        likes: m.likes,
        comments: m.comments,
        saves: m.saves,
        shares: m.shares,
        interactions: m.interactions,
        raw: m.raw,
      })
      collected++
    } catch (err) {
      errors.push(`${pub.id}: ${err instanceof Error ? err.message : String(err)}`)
    }
    await admin.from('publications').update({ last_metrics_at: new Date().toISOString() }).eq('id', pub.id)
  }
  return { collected, errors }
}
