import { z } from 'zod'

export const slideSchema = z.object({
  kind: z.enum(['cover', 'content', 'cta']),
  heading: z.string().max(140),
  body: z.string().max(400).default(''),
})
export type Slide = z.infer<typeof slideSchema>

export const CHANNELS = ['organic', 'paid', 'both'] as const
export type Channel = (typeof CHANNELS)[number]

export const PLATFORMS = ['instagram', 'facebook'] as const
export type Platform = (typeof PLATFORMS)[number]

export type BrandColors = {
  background: string
  surface: string
  text: string
  accent: string
  muted: string
}

export type Brand = {
  id: string
  name: string
  slug: string
  language: string
  handle: string | null
  voice: string
  audience: string
  pillars: string
  offer: string
  cta: string
  colors: BrandColors
  ig_user_id: string | null
  fb_page_id: string | null
}

export type ContentStatus = 'draft' | 'in_review' | 'approved' | 'scheduled' | 'published' | 'rejected' | 'failed'

export type ContentItem = {
  id: string
  brand_id: string
  topic_id: string | null
  format: 'carousel' | 'single_image'
  intent: 'organic' | 'paid'
  skills_used: string[]
  hook: string
  caption: string
  hashtags: string[]
  slides: Slide[]
  rationale: string
  suggested_channel: Channel | null
  channel: Channel | null
  platforms: Platform[]
  status: ContentStatus
  review_notes: string
  /** Aprovação humana explícita: a base de dados recusa approved/scheduled/published sem isto. */
  approved_at: string | null
  approved_by: string | null
  rendered_at: string | null
  asset_urls: string[]
  model: string | null
  created_at: string
  updated_at: string
}

export type PublishMethod = 'manual' | 'api'

export type Publication = {
  id: string
  owner_id: string
  content_item_id: string
  platform: Platform
  account_id: string | null
  /** manual = a pessoa publica e marca como publicado; api = o cron publica pela Meta. */
  method: PublishMethod
  status: 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled'
  scheduled_at: string
  published_at: string | null
  external_id: string | null
  permalink: string | null
  attempts: number
  last_error: string | null
  last_metrics_at: string | null
}

export const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: 'Por rever',
  in_review: 'Em revisão',
  approved: 'Aprovado',
  scheduled: 'Agendado',
  published: 'Publicado',
  rejected: 'Rejeitado',
  failed: 'Falhou',
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  organic: 'Orgânico',
  paid: 'Pago',
  both: 'Orgânico + pago',
}

/** Monta a legenda final (texto + hashtags), respeitando o limite do Instagram. */
export function buildCaption(caption: string, hashtags: string[]): string {
  const tags = hashtags
    .map((t) => t.trim().replace(/^#?/, '#'))
    .filter((t) => t.length > 1)
    .slice(0, 30)
  const full = tags.length ? `${caption.trim()}\n\n${tags.join(' ')}` : caption.trim()
  return full.slice(0, 2200)
}

/** Métricas que se registam à mão (nomes iguais aos da API da Meta). Usa-se `views`, nunca `impressions`/`plays`. */
export const MANUAL_METRICS = [
  { key: 'views', label: 'Visualizações' },
  { key: 'reach', label: 'Alcance' },
  { key: 'likes', label: 'Gostos' },
  { key: 'comments', label: 'Comentários' },
  { key: 'saved', label: 'Guardados' },
  { key: 'shares', label: 'Partilhas' },
] as const

export const METRIC_AGES = ['24h', '48h', '7d', '30d'] as const
export type MetricAge = (typeof METRIC_AGES)[number]

/**
 * Lê as métricas de um formulário: campo vazio fica de fora ("sem dados"), nunca 0.
 * Devolve null se nenhum campo foi preenchido; lança erro se algum valor não for um inteiro ≥ 0.
 */
export function parseManualMetrics(get: (key: string) => string | null): Record<string, number> | null {
  const out: Record<string, number> = {}
  for (const { key, label } of MANUAL_METRICS) {
    const raw = (get(key) ?? '').replace(/[\s.]/g, '').trim()
    if (raw === '') continue
    if (!/^\d+$/.test(raw)) throw new Error(`${label}: escreve um número inteiro (ou deixa vazio se não souberes).`)
    out[key] = Number(raw)
  }
  return Object.keys(out).length ? out : null
}
