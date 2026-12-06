'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { generateContent } from '@/lib/ai/generate'
import { INTENTS, type Intent } from '@/lib/ai/skills'
import { renderAndUpload } from '@/lib/assets'
import { BRAND_COOKIE, getLearnings, getRecentHooks } from '@/lib/data'
import { graph, publishOne } from '@/lib/publish'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireUser, supabaseServer } from '@/lib/supabase/server'
import { lisbonLocalToUtc } from '@/lib/time'
import { env } from '@/lib/env'
import { CHANNELS, METRIC_AGES, PLATFORMS, parseManualMetrics, slideSchema, type Brand, type ContentItem, type Platform, type Publication, type PublishMethod } from '@/lib/types'

export type ActionState = { ok: boolean; message: string } | null

const fail = (message: string): ActionState => ({ ok: false, message })
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ─── Sessão ────────────────────────────────────────────────────────────────
export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const supabase = await supabaseServer()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return fail('Email ou palavra-passe errados.')
  redirect('/conteudos')
}

export async function signOut() {
  const supabase = await supabaseServer()
  await supabase.auth.signOut()
  redirect('/login')
}

// ─── Marcas ────────────────────────────────────────────────────────────────
export async function selectBrand(formData: FormData) {
  const id = String(formData.get('brand_id') ?? '')
  ;(await cookies()).set(BRAND_COOKIE, id, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 })
  refresh()
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (usa #RRGGBB)')
const brandSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, 'Nome demasiado curto'),
  language: z.string().trim().min(2),
  handle: z.string().trim().transform((s) => s.replace(/^@/, '') || null),
  voice: z.string().trim(),
  audience: z.string().trim(),
  pillars: z.string().trim(),
  offer: z.string().trim(),
  cta: z.string().trim().max(40, 'CTA com no máximo 40 caracteres (cabe no botão do slide)'),
  ig_user_id: z.string().trim().transform((s) => s || null),
  fb_page_id: z.string().trim().transform((s) => s || null),
  colors: z.object({ background: hex, surface: hex, text: hex, accent: hex, muted: hex }),
})

const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export async function saveBrand(_: ActionState, formData: FormData): Promise<ActionState> {
  const raw = Object.fromEntries(formData)
  const parsed = brandSchema.safeParse({
    ...raw,
    id: raw.id || undefined,
    colors: {
      background: raw.color_background,
      surface: raw.color_surface,
      text: raw.color_text,
      accent: raw.color_accent,
      muted: raw.color_muted,
    },
  })
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Dados inválidos')
  const { id, ...values } = parsed.data
  try {
    const { supabase } = await requireUser()
    if (id) {
      const { error } = await supabase.from('brands').update(values).eq('id', id)
      if (error) throw error
    } else {
      const { data, error } = await supabase
        .from('brands')
        .insert({ ...values, slug: slugify(values.name) })
        .select('id')
        .single()
      if (error) throw error
      ;(await cookies()).set(BRAND_COOKIE, data.id, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 })
    }
  } catch (e) {
    return fail(`Não foi possível guardar: ${errMsg(e)}`)
  }
  refresh()
  return { ok: true, message: 'Marca guardada.' }
}

export async function addLearning(formData: FormData) {
  const text = String(formData.get('text') ?? '').trim()
  const brandId = String(formData.get('brand_id') ?? '')
  if (!text) return
  const { supabase } = await requireUser()
  await supabase.from('learnings').insert({ brand_id: brandId, text, source: 'manual' })
  refresh()
}

export async function toggleLearning(formData: FormData) {
  const id = String(formData.get('id') ?? '')
  const active = formData.get('active') === 'true'
  const { supabase } = await requireUser()
  await supabase.from('learnings').update({ active: !active }).eq('id', id)
  refresh()
}

// ─── Ideias ────────────────────────────────────────────────────────────────
export async function addIdea(_: ActionState, formData: FormData): Promise<ActionState> {
  const title = String(formData.get('title') ?? '').trim()
  if (title.length < 3) return fail('Escreve a ideia (pelo menos 3 caracteres).')
  const { supabase } = await requireUser()
  const { error } = await supabase.from('topics').insert({
    brand_id: String(formData.get('brand_id')),
    title,
    notes: String(formData.get('notes') ?? '').trim(),
    source_url: String(formData.get('source_url') ?? '').trim() || null,
  })
  if (error) return fail(error.message)
  refresh()
  return { ok: true, message: 'Ideia guardada.' }
}

export async function discardIdea(formData: FormData) {
  const { supabase } = await requireUser()
  await supabase.from('topics').update({ status: 'discarded' }).eq('id', String(formData.get('id')))
  refresh()
}

// ─── Gerar ─────────────────────────────────────────────────────────────────
async function loadBrand(brandId: string): Promise<Brand> {
  const { supabase } = await requireUser()
  const { data, error } = await supabase.from('brands').select('*').eq('id', brandId).single()
  if (error || !data) throw new Error('Marca não encontrada.')
  return data as Brand
}

/** Gera um conteúdo a partir de uma ideia (existente ou escrita na hora) e abre-o para revisão. */
export async function generateFromIdea(_: ActionState, formData: FormData): Promise<ActionState> {
  const format = formData.get('format') === 'single_image' ? 'single_image' : 'carousel'
  const intentRaw = String(formData.get('intent') ?? 'organic')
  const intent: Intent = (INTENTS as readonly string[]).includes(intentRaw) ? (intentRaw as Intent) : 'organic'
  let newId: string
  try {
    const { supabase } = await requireUser()
    let topicId = String(formData.get('topic_id') ?? '') || null
    let brandId = String(formData.get('brand_id') ?? '')
    let idea: { title: string; notes: string; source_url: string | null }

    if (topicId) {
      const { data, error } = await supabase.from('topics').select('*').eq('id', topicId).single()
      if (error || !data) return fail('Ideia não encontrada.')
      idea = data
      brandId = data.brand_id
    } else {
      const title = String(formData.get('title') ?? '').trim()
      if (title.length < 3) return fail('Escreve a ideia (pelo menos 3 caracteres).')
      idea = { title, notes: String(formData.get('notes') ?? '').trim(), source_url: null }
      const { data, error } = await supabase.from('topics').insert({ brand_id: brandId, ...idea, origin: 'manual' }).select('id').single()
      if (error) throw error
      topicId = data.id
    }

    const brand = await loadBrand(brandId)
    const [learnings, recentHooks] = await Promise.all([getLearnings(brand.id), getRecentHooks(brand.id)])
    const gen = await generateContent({ brand, intent, format, idea, learnings, recentHooks })

    const { data: item, error } = await supabase
      .from('content_items')
      .insert({
        brand_id: brand.id,
        topic_id: topicId,
        format,
        intent,
        skills_used: gen.skills,
        hook: gen.hook,
        caption: gen.caption,
        hashtags: gen.hashtags,
        slides: gen.slides,
        rationale: gen.rationale,
        suggested_channel: gen.suggested_channel,
        model: gen.model,
      })
      .select('id')
      .single()
    if (error) throw error
    newId = item.id

    const urls = await renderAndUpload(brand, newId, gen.slides)
    await supabase.from('content_items').update({ asset_urls: urls, rendered_at: new Date().toISOString() }).eq('id', newId)
    await supabase.from('topics').update({ status: 'used' }).eq('id', topicId)
  } catch (e) {
    return fail(`Falhou a geração: ${errMsg(e)}`)
  }
  redirect(`/conteudos/${newId}`)
}

// ─── Editar / rever ────────────────────────────────────────────────────────
async function loadItem(id: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase.from('content_items').select('*, brand:brands(*)').eq('id', id).single()
  if (error || !data) throw new Error('Conteúdo não encontrado.')
  return { supabase, user, item: data as ContentItem & { brand: Brand } }
}

const EDITABLE: ContentItem['status'][] = ['draft', 'in_review', 'approved', 'rejected', 'failed']

export async function saveContent(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get('id'))
  try {
    const { supabase, item } = await loadItem(id)
    if (!EDITABLE.includes(item.status)) return fail('Cancela o agendamento antes de editar.')
    const slides = z.array(slideSchema).min(1).max(10).parse(JSON.parse(String(formData.get('slides') ?? '[]')))
    const hashtags = String(formData.get('hashtags') ?? '')
      .split(/[\s,]+/)
      .map((h) => h.replace(/^#/, '').trim())
      .filter(Boolean)
    const update = {
      hook: String(formData.get('hook') ?? '').trim(),
      caption: String(formData.get('caption') ?? '').trim(),
      hashtags,
      slides,
    }
    const urls = await renderAndUpload(item.brand, id, slides)
    const { error } = await supabase
      .from('content_items')
      .update({ ...update, asset_urls: urls, rendered_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw error
  } catch (e) {
    return fail(`Não foi possível guardar: ${errMsg(e)}`)
  }
  refresh()
  return { ok: true, message: 'Guardado e slides atualizados.' }
}

export async function reviseWithAI(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get('id'))
  const instructions = String(formData.get('instructions') ?? '').trim()
  if (instructions.length < 3) return fail('Diz o que queres mudar.')
  try {
    const { supabase, item } = await loadItem(id)
    if (!EDITABLE.includes(item.status)) return fail('Cancela o agendamento antes de editar.')
    let idea = { title: item.hook, notes: '', source_url: null as string | null }
    if (item.topic_id) {
      const { data } = await supabase.from('topics').select('title, notes, source_url').eq('id', item.topic_id).single()
      if (data) idea = data
    }
    const [learnings, recentHooks] = await Promise.all([getLearnings(item.brand.id), getRecentHooks(item.brand.id)])
    const gen = await generateContent({
      brand: item.brand,
      intent: item.intent,
      format: item.format,
      idea,
      learnings,
      recentHooks: recentHooks.filter((h) => h !== item.hook),
      revision: { previous: { hook: item.hook, slides: item.slides, caption: item.caption }, instructions },
    })
    const urls = await renderAndUpload(item.brand, id, gen.slides)
    const { error } = await supabase
      .from('content_items')
      .update({
        hook: gen.hook,
        caption: gen.caption,
        hashtags: gen.hashtags,
        slides: gen.slides,
        rationale: gen.rationale,
        suggested_channel: gen.suggested_channel,
        model: gen.model,
        skills_used: gen.skills,
        status: 'draft',
        approved_at: null,
        approved_by: null,
        asset_urls: urls,
        rendered_at: new Date().toISOString(),
      })
      .eq('id', id)
    if (error) throw error
  } catch (e) {
    return fail(`Falhou a revisão: ${errMsg(e)}`)
  }
  refresh()
  return { ok: true, message: 'Nova versão pronta.' }
}

// ─── Decidir ───────────────────────────────────────────────────────────────
const DECISIONS = ['approve', 'schedule', 'publish'] as const

/**
 * Painel de decisão: aprova com o canal e as plataformas escolhidos e, conforme o botão,
 * fica só aprovado, agenda para a hora escolhida ou publica já. Tudo num passo.
 */
export async function decideContent(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get('id'))
  const decision = z.enum(DECISIONS).catch('approve').parse(formData.get('decision'))
  const channel = z.enum(CHANNELS).safeParse(formData.get('channel'))
  if (!channel.success) return fail('Escolhe o canal: orgânico, pago ou ambos.')
  const platforms = formData.getAll('platforms').map(String).filter((p): p is Platform => (PLATFORMS as readonly string[]).includes(p))
  if (channel.data !== 'paid' && platforms.length === 0) return fail('Escolhe pelo menos uma plataforma.')
  if (channel.data === 'paid' && decision !== 'approve') return fail('Conteúdo só pago: a criação de campanhas chega na Fase 3.')

  let when: Date | null = null
  if (decision === 'schedule') {
    const raw = String(formData.get('when') ?? '')
    const local = raw === 'custom' ? String(formData.get('when_custom') ?? '') : raw
    if (!local) return fail('Escolhe quando publicar.')
    try {
      when = lisbonLocalToUtc(local)
    } catch {
      return fail('Data inválida.')
    }
    if (when.getTime() < Date.now() - 60_000) return fail('Essa hora já passou. Usa "Publicar já".')
  }

  const manual = env().PUBLISH_MODE === 'manual'
  const results: Awaited<ReturnType<typeof publishOne>>[] = []
  try {
    const { supabase, user, item } = await loadItem(id)
    if (!EDITABLE.includes(item.status)) return fail('Este conteúdo já está agendado ou publicado.')
    if (platforms.includes('instagram') && item.asset_urls.length > 10) return fail('O Instagram aceita no máximo 10 imagens.')
    // Aprovação humana explícita: fica registado quem aprovou e quando (a base de dados exige-o).
    const approval = { approved_at: new Date().toISOString(), approved_by: user.id }
    const { error } = await supabase
      .from('content_items')
      .update({ status: 'approved', channel: channel.data, platforms, review_notes: '', ...approval })
      .eq('id', id)
    if (error) throw error

    if (decision !== 'approve') {
      assertSchedulable({ ...item, ...approval, status: 'approved', channel: channel.data, platforms })
      await supabase.from('content_items').update({ status: 'scheduled' }).eq('id', id)
      if (manual) {
        // Publicação manual: a hora é um lembrete; quem publica é a pessoa ("Publicar à mão").
        await createPublications(id, user.id, platforms, when ?? new Date(), 'scheduled', 'manual')
      } else if (decision === 'schedule') {
        await createPublications(id, user.id, platforms, when!, 'scheduled', 'api')
      } else {
        const pubs = await createPublications(id, user.id, platforms, new Date(), 'publishing', 'api')
        for (const p of pubs) results.push(await publishOne({ ...p, attempts: 3 })) // sem novas tentativas automáticas
      }
    }
  } catch (e) {
    return fail(errMsg(e))
  }
  refresh()
  if (decision === 'approve') return { ok: true, message: 'Aprovado.' }
  if (manual) {
    return {
      ok: true,
      message: decision === 'schedule' ? 'Aprovado e agendado. Na hora aparece um aviso para publicares.' : 'Aprovado. Segue os passos em "Publicar à mão".',
    }
  }
  if (decision === 'schedule') return { ok: true, message: 'Aprovado e agendado.' }
  const failed = results.filter((r) => !r.ok)
  return failed.length
    ? fail(`Falhou em ${failed.map((f) => `${f.platform}: ${f.error}`).join(' · ')}`)
    : { ok: true, message: 'Publicado.' }
}

export async function rejectContent(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get('id'))
  const feedback = String(formData.get('feedback') ?? '').trim()
  const remember = formData.get('remember') === 'on'
  try {
    const { supabase, item } = await loadItem(id)
    if (!EDITABLE.includes(item.status)) return fail('Cancela o agendamento antes de rejeitar.')
    await supabase
      .from('content_items')
      .update({ status: 'rejected', review_notes: feedback, approved_at: null, approved_by: null })
      .eq('id', id)
    if (feedback && remember) {
      await supabase.from('learnings').insert({ brand_id: item.brand_id, text: feedback, source: 'feedback' })
    }
  } catch (e) {
    return fail(errMsg(e))
  }
  refresh()
  return { ok: true, message: remember && feedback ? 'Rejeitado. O comentário passa a orientar as próximas gerações.' : 'Rejeitado.' }
}

// ─── Agendar / publicar ────────────────────────────────────────────────────
async function createPublications(
  itemId: string,
  ownerId: string,
  platforms: string[],
  when: Date,
  status: Publication['status'],
  method: PublishMethod,
) {
  const admin = supabaseAdmin()
  const rows = platforms.map((platform) => ({
    owner_id: ownerId,
    content_item_id: itemId,
    platform,
    method,
    status,
    scheduled_at: when.toISOString(),
    attempts: 0,
    last_error: null,
    locked_at: status === 'publishing' ? new Date().toISOString() : null,
    external_id: null,
    permalink: null,
    published_at: null,
  }))
  // Desde a 0004 já não há unique (content_item_id, platform) para o upsert: reaproveita-se a
  // publicação anterior da mesma plataforma (cancelada/falhada) ou cria-se uma nova.
  const { data: existing, error: exErr } = await admin
    .from('publications')
    .select('id, platform')
    .eq('content_item_id', itemId)
    .in('platform', platforms)
    .neq('status', 'published')
    .order('created_at', { ascending: false })
  if (exErr) throw new Error(exErr.message)
  const reuse = new Map<string, string>()
  for (const p of existing ?? []) if (!reuse.has(p.platform)) reuse.set(p.platform, p.id)

  const out: Publication[] = []
  for (const row of rows) {
    const id = reuse.get(row.platform)
    const query = id
      ? admin.from('publications').update(row).eq('id', id)
      : admin.from('publications').insert(row)
    const { data, error } = await query.select('*').single()
    if (error) throw new Error(error.message)
    out.push(data as Publication)
  }
  return out
}

function assertSchedulable(item: ContentItem) {
  if (item.status !== 'approved' || !item.approved_at) throw new Error('Aprova o conteúdo antes de agendar.')
  if (item.channel === 'paid') throw new Error('Conteúdo só pago: a criação de campanhas chega na Fase 3.')
  if (item.asset_urls.length === 0) throw new Error('Não há slides renderizados.')
}

export async function cancelSchedule(formData: FormData) {
  const id = String(formData.get('id'))
  const { supabase } = await requireUser()
  await supabase.from('publications').update({ status: 'cancelled' }).eq('content_item_id', id).eq('status', 'scheduled')
  const { data: left } = await supabase
    .from('publications')
    .select('status')
    .eq('content_item_id', id)
    .in('status', ['publishing', 'published'])
  if (!left?.length) await supabase.from('content_items').update({ status: 'approved' }).eq('id', id)
  refresh()
}

// ─── Publicação manual ─────────────────────────────────────────────────────
/** O conteúdo fica "publicado" quando todas as publicações (não canceladas) estão publicadas. */
async function syncManualStatus(supabase: Awaited<ReturnType<typeof requireUser>>['supabase'], itemId: string) {
  const { data } = await supabase.from('publications').select('status').eq('content_item_id', itemId).neq('status', 'cancelled')
  const statuses = (data ?? []).map((p) => p.status as Publication['status'])
  const status: ContentItem['status'] = statuses.length && statuses.every((s) => s === 'published') ? 'published' : 'scheduled'
  await supabase.from('content_items').update({ status }).eq('id', itemId)
}

/** A pessoa publicou à mão no Instagram/Facebook: regista quando e (opcional) o link do post. */
export async function markPublished(_: ActionState, formData: FormData): Promise<ActionState> {
  const pubId = String(formData.get('publication_id'))
  const permalink = String(formData.get('permalink') ?? '').trim()
  if (permalink && !/^https:\/\/(www\.)?(instagram\.com|facebook\.com|fb\.com|m\.facebook\.com)\//.test(permalink)) {
    return fail('O link tem de ser de instagram.com ou facebook.com (ou deixa vazio).')
  }
  const rawWhen = String(formData.get('published_at') ?? '')
  let publishedAt = new Date()
  if (rawWhen) {
    try {
      publishedAt = lisbonLocalToUtc(rawWhen)
    } catch {
      return fail('Data inválida.')
    }
    if (publishedAt.getTime() > Date.now() + 5 * 60_000) return fail('A data de publicação não pode ser no futuro.')
  }
  try {
    const { supabase } = await requireUser()
    // RLS: só atualiza publicações da própria utilizadora.
    const { data, error } = await supabase
      .from('publications')
      .update({ status: 'published', published_at: publishedAt.toISOString(), permalink: permalink || null, last_error: null })
      .eq('id', pubId)
      .eq('method', 'manual')
      .in('status', ['scheduled', 'failed', 'published'])
      .select('content_item_id')
      .maybeSingle()
    if (error) throw error
    if (!data) return fail('Publicação não encontrada.')
    await syncManualStatus(supabase, data.content_item_id)
  } catch (e) {
    return fail(errMsg(e))
  }
  refresh()
  return { ok: true, message: 'Marcado como publicado.' }
}

/** Desfaz "Marcar como publicado" (ex.: clique por engano). */
export async function unmarkPublished(formData: FormData) {
  const pubId = String(formData.get('publication_id'))
  const { supabase } = await requireUser()
  const { data } = await supabase
    .from('publications')
    .update({ status: 'scheduled', published_at: null, permalink: null })
    .eq('id', pubId)
    .eq('method', 'manual')
    .eq('status', 'published')
    .select('content_item_id')
    .maybeSingle()
  if (data) await syncManualStatus(supabase, data.content_item_id)
  refresh()
}

/** Métricas registadas à mão num checkpoint. Campo vazio = "sem dados" (fica de fora), nunca 0. */
export async function saveManualMetrics(_: ActionState, formData: FormData): Promise<ActionState> {
  const pubId = String(formData.get('publication_id'))
  const age = z.enum(METRIC_AGES).safeParse(formData.get('age'))
  if (!age.success) return fail('Escolhe o momento (24h, 48h, 7 dias ou 30 dias).')
  let metrics: Record<string, number> | null
  try {
    metrics = parseManualMetrics((k) => formData.get(k) as string | null)
  } catch (e) {
    return fail(errMsg(e))
  }
  if (!metrics) return fail('Preenche pelo menos uma métrica.')
  try {
    const { supabase, user } = await requireUser()
    const { data: pub } = await supabase.from('publications').select('id, status').eq('id', pubId).maybeSingle()
    if (!pub) return fail('Publicação não encontrada.')
    if (pub.status !== 'published') return fail('Marca primeiro como publicado.')
    const { error } = await supabase
      .from('metric_snapshots')
      .upsert(
        { owner_id: user.id, publication_id: pubId, age: age.data, metrics, source: 'manual', error: null, captured_at: new Date().toISOString() },
        { onConflict: 'publication_id,age' },
      )
    if (error) throw error
  } catch (e) {
    return fail(errMsg(e))
  }
  refresh()
  return { ok: true, message: `Métricas de ${age.data} guardadas.` }
}

export async function backToDraft(formData: FormData) {
  const id = String(formData.get('id'))
  const { supabase } = await requireUser()
  await supabase
    .from('content_items')
    .update({ status: 'draft', approved_at: null, approved_by: null })
    .eq('id', id)
    .in('status', ['in_review', 'approved', 'rejected', 'failed'])
  refresh()
}

// ─── Meta: descobrir IDs ───────────────────────────────────────────────────
export async function discoverMetaAccounts(): Promise<ActionState> {
  try {
    await requireUser()
    const res = await graph().get<{
      data: { id: string; name: string; instagram_business_account?: { id: string; username?: string } }[]
    }>('me/accounts', { fields: 'id,name,instagram_business_account{id,username}', limit: 50 })
    if (!res.data?.length) return fail('O token não tem páginas atribuídas. Atribui a página ao utilizador de sistema no Business Manager.')
    const lines = res.data.map(
      (p) =>
        `${p.name} — página ${p.id}` +
        (p.instagram_business_account
          ? ` · Instagram @${p.instagram_business_account.username ?? '?'} ${p.instagram_business_account.id}`
          : ' · sem Instagram ligado'),
    )
    return { ok: true, message: lines.join('\n') }
  } catch (e) {
    return fail(`Meta: ${errMsg(e)}`)
  }
}
