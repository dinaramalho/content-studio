import 'server-only'
import { accountById, accountFor, type ConnectedAccount } from '@/lib/accounts'
import { env } from '@/lib/env'
import { MetaApiError } from '@/lib/meta/graph'
import { instagramInsights, publishInstagram, publishingLimit, quotaExhausted } from '@/lib/meta/instagram'
import { publishFacebook } from '@/lib/meta/facebook'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { buildCaption, type Brand, type ContentItem, type Publication } from '@/lib/types'

const MAX_ATTEMPTS = 3

/** Conta da publicação: a que ficou ligada ao agendar, ou a conta atual da marca nessa plataforma. */
async function accountForPublication(pub: Publication, brandId: string): Promise<ConnectedAccount | null> {
  if (pub.account_id) return accountById(pub.account_id)
  return accountFor(brandId, pub.platform)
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

export async function publishOne(pub: Publication): Promise<PublishResult> {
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
    const conn = await accountForPublication(pub, item.brand_id)
    if (!conn) return fail(`A marca não tem conta de ${pub.platform === 'instagram' ? 'Instagram' : 'Facebook'} ligada.`, false)
    const { account, graph: g, token } = conn
    if (account.status !== 'connected') {
      return fail(`A conta ${account.username ?? account.external_id} precisa de voltar a ser ligada.`, false)
    }
    if (!pub.account_id) await admin.from('publications').update({ account_id: account.id }).eq('id', pub.id)

    let externalId: string
    let permalink: string | null
    if (pub.platform === 'instagram') {
      // A quota vem sempre da API (content_publishing_limit), nunca de um número fixo no código.
      const limit = await publishingLimit(g, account.external_id)
      if (quotaExhausted(limit)) {
        return fail(`Limite de publicações do Instagram atingido (${limit.usage}/${limit.total}). Nova tentativa mais tarde.`, true)
      }
      const r = await publishInstagram(g, account.external_id, item.asset_urls, caption)
      externalId = r.mediaId
      permalink = r.permalink
    } else {
      const r = await publishFacebook(g, account.external_id, item.asset_urls, caption, token)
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
  const results: PublishResult[] = []
  for (const pub of (data ?? []) as Publication[]) results.push(await publishOne(pub))
  return results
}

/**
 * Chamado pelo cron: grava um snapshot de métricas por checkpoint (24h, 48h, 7d, 30d) em
 * metric_snapshots. A lista do que está devido vem de due_metric_snapshots (idempotente:
 * unique (publication_id, age)). Resposta vazia da API fica como metrics = null ("sem dados"), nunca 0.
 */
export async function collectMetrics(limit = 25): Promise<{ collected: number; empty: number; errors: string[] }> {
  const admin = supabaseAdmin()
  const { data: due, error } = await admin.rpc('due_metric_snapshots', { max_rows: limit })
  if (error) throw new Error(`Erro ao listar métricas devidas: ${error.message}`)
  const dueRows = (due ?? []) as { publication_id: string; age: string }[]
  if (dueRows.length === 0) return { collected: 0, empty: 0, errors: [] }

  const { data: pubs, error: pubErr } = await admin
    .from('publications')
    .select('*, content_item:content_items(brand_id)')
    .in('id', [...new Set(dueRows.map((d) => d.publication_id))])
  if (pubErr) throw new Error(pubErr.message)
  type Row = Publication & { content_item: { brand_id: string } | null }
  const byId = new Map(((pubs ?? []) as Row[]).map((p) => [p.id, p]))

  const metricsList = env().META_IG_METRICS
  // Publicações anteriores às contas não têm account_id: usa-se a conta de Instagram da marca.
  const accounts = new Map<string, Promise<ConnectedAccount | null>>()
  const accountOf = (pub: Row) => {
    const k = pub.account_id ?? `brand:${pub.content_item?.brand_id}`
    if (!accounts.has(k)) {
      accounts.set(
        k,
        pub.account_id ? accountById(pub.account_id) : pub.content_item ? accountFor(pub.content_item.brand_id, 'instagram') : Promise.resolve(null),
      )
    }
    return accounts.get(k)!
  }
  const errors: string[] = []
  let collected = 0
  let empty = 0
  for (const { publication_id, age } of dueRows) {
    const pub = byId.get(publication_id)
    if (!pub) continue
    let metrics: Record<string, number> | null = null
    let errorMsg: string | null = null
    if (pub.platform !== 'instagram') {
      errorMsg = 'Métricas do Facebook ainda não são recolhidas.'
    } else if (!pub.external_id) {
      errorMsg = 'Publicação sem id da Meta.'
    } else {
      try {
        const conn = await accountOf(pub)
        if (!conn) throw new Error('A marca não tem conta de Instagram ligada.')
        const m = await instagramInsights(conn.graph, pub.external_id, metricsList)
        metrics = Object.keys(m.raw).length ? m.raw : null
      } catch (err) {
        errorMsg = err instanceof Error ? err.message : String(err)
        errors.push(`${pub.id} (${age}): ${errorMsg}`)
        // Erro temporário: não grava, volta a tentar na próxima execução (a janela é de 3 dias).
        if (!(err instanceof MetaApiError) || err.retryable) continue
      }
    }
    const { error: insErr } = await admin
      .from('metric_snapshots')
      .upsert(
        { owner_id: pub.owner_id, publication_id: pub.id, age, metrics, error: errorMsg, captured_at: new Date().toISOString() },
        { onConflict: 'publication_id,age' },
      )
    if (insErr) errors.push(`${pub.id} (${age}): ${insErr.message}`)
    else if (metrics) collected++
    else empty++
    await admin.from('publications').update({ last_metrics_at: new Date().toISOString() }).eq('id', pub.id)
  }
  return { collected, empty, errors }
}
