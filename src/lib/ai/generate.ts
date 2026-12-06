import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { env } from '@/lib/env'
import { loadSkills, type Intent } from '@/lib/ai/skills'
import type { Brand, Channel, Slide } from '@/lib/types'

// Esquema pedido ao modelo (sem limites numéricos: são aplicados depois, em normalize()).
const outputSchema = z.object({
  hook: z.string().describe('O gancho: a frase que faz parar o scroll. Curta.'),
  slides: z
    .array(
      z.object({
        kind: z.enum(['cover', 'content', 'cta']),
        heading: z.string().describe('Título do slide. Máx. ~60 caracteres.'),
        body: z.string().describe('Texto de apoio. Máx. ~220 caracteres. Vazio no slide de capa se não for preciso.'),
      }),
    )
    .describe('Primeiro slide "cover", último "cta", os do meio "content".'),
  caption: z.string().describe('Legenda do post, com quebra de linha entre ideias e CTA no fim. Sem hashtags.'),
  hashtags: z.array(z.string()).describe('5 a 12 hashtags relevantes, sem espaços.'),
  suggested_channel: z.enum(['organic', 'paid', 'both']),
  rationale: z
    .string()
    .describe('2-3 frases: porque é que este conteúdo deve funcionar e porque sugeres este canal.'),
})

export type GeneratedContent = {
  hook: string
  slides: Slide[]
  caption: string
  hashtags: string[]
  suggested_channel: Channel
  rationale: string
  model: string
  skills: string[]
}

export type GenerateInput = {
  brand: Brand
  /** orgânico = valor/partilha para crescer; pago = criativo de anúncio centrado na oferta. */
  intent: Intent
  format: 'carousel' | 'single_image'
  idea: { title: string; notes: string; source_url?: string | null }
  learnings: string[]
  recentHooks: string[]
  /** Pedido de alteração ao regenerar um conteúdo existente. */
  revision?: { previous: { hook: string; slides: Slide[]; caption: string }; instructions: string }
}

export function buildPrompt(input: GenerateInput): { system: string; user: string } {
  const { brand, format, idea, learnings, recentHooks, revision, intent } = input
  const slideRule =
    format === 'carousel'
      ? 'Formato: carrossel de Instagram com 5 a 8 slides (1 capa, 3-6 de conteúdo, 1 CTA). Cada slide deve fazer sentido sozinho e puxar para o seguinte.'
      : 'Formato: imagem única. Devolve exatamente 1 slide do tipo "cover" com uma ideia forte e clara.'

  const LANGUAGE_INSTRUCTION: Record<string, string> = {
    'pt-PT': 'português europeu (PT-PT), nunca português do Brasil',
    en: 'inglês (English), natural e idiomático, nunca traduzido à letra do português',
    es: 'espanhol (español) de Espanha, natural e idiomático',
  }

  const system = [
    `És a estratega de conteúdo e copywriter da marca "${brand.name}".`,
    `Escreves em ${LANGUAGE_INSTRUCTION[brand.language] ?? brand.language}. Slides, legenda e hashtags, tudo nessa língua.`,
    'Escreves como uma pessoa, não como uma IA: frases concretas, sem clichés ("desbloqueia", "mergulha", "no mundo de hoje"), sem emojis em excesso, sem exageros que não possas provar.',
    'Nunca inventes testemunhos, números, resultados, prémios ou escassez.',
    '',
    `Tom de voz: ${brand.voice || '(não definido — caloroso, direto, especialista)'}`,
    `Público: ${brand.audience || '(não definido)'}`,
    `Pilares de conteúdo:\n${brand.pillars || '(não definidos)'}`,
    `Oferta principal: ${brand.offer || '(não definida)'}`,
    `CTA por defeito: ${brand.cta || '(não definido)'}`,
    '',
    'Escolha de canal:',
    '- "organic": valor/educação/entretenimento para crescer audiência.',
    '- "paid": conteúdo centrado na oferta com CTA de conversão claro (vale a pena pôr dinheiro desde o início).',
    '- "both": conteúdo de valor com forte potencial de partilha que pode ser promovido se performar bem.',
  ].join('\n')

  const intentRule =
    intent === 'paid'
      ? 'Objetivo: CRIATIVO DE ANÚNCIO (Meta). Escreve para quem ainda não conhece a marca: gancho que pára o scroll nos primeiros segundos, um único ângulo claro, prova concreta, CTA direto ligado à oferta. Usa os playbooks ad-creative/ads. O canal sugerido deve ser "paid" ou "both".'
      : 'Objetivo: CONTEÚDO ORGÂNICO. Valor real que dê vontade de guardar e partilhar; o CTA é leve (guardar, partilhar, seguir, ou a oferta só no fim). Usa o playbook social (estruturas de carrossel e ganchos).'

  const user = [
    intentRule,
    slideRule,
    '',
    `Ideia: ${idea.title}`,
    idea.notes ? `Notas: ${idea.notes}` : '',
    idea.source_url ? `Fonte: ${idea.source_url}` : '',
    '',
    learnings.length
      ? `Aprendizagens desta marca (respeita-as):\n${learnings.map((l) => `- ${l}`).join('\n')}`
      : '',
    recentHooks.length
      ? `Ganchos usados recentemente (não repitas a estrutura):\n${recentHooks.map((h) => `- ${h}`).join('\n')}`
      : '',
    revision
      ? [
          '',
          'ESTÁS A REVER UMA VERSÃO ANTERIOR.',
          `Gancho anterior: ${revision.previous.hook}`,
          `Slides anteriores:\n${revision.previous.slides.map((s, i) => `${i + 1}. [${s.kind}] ${s.heading} — ${s.body}`).join('\n')}`,
          `Legenda anterior: ${revision.previous.caption}`,
          `Pedido de alteração: ${revision.instructions}`,
        ].join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  return { system, user }
}

/** Aplica limites e garante a estrutura capa → conteúdo → CTA. */
export function normalize(raw: z.infer<typeof outputSchema>, format: 'carousel' | 'single_image'): Omit<GeneratedContent, 'model' | 'skills'> {
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s).trim()
  let slides: Slide[] = raw.slides
    .filter((s) => s.heading.trim() || s.body.trim())
    .map((s) => ({ kind: s.kind, heading: clip(s.heading, 120), body: clip(s.body, 320) }))

  if (format === 'single_image') {
    slides = slides.slice(0, 1).map((s) => ({ ...s, kind: 'cover' as const }))
  } else {
    slides = slides.slice(0, 10)
    if (slides.length) {
      slides = slides.map((s, i) => ({
        ...s,
        kind: i === 0 ? 'cover' : i === slides.length - 1 && slides.length > 2 ? 'cta' : 'content',
      }))
    }
  }
  if (slides.length === 0) throw new Error('O modelo não devolveu slides.')

  const hashtags = Array.from(
    new Set(raw.hashtags.map((h) => h.replace(/[^\p{L}\p{N}_]/gu, '')).filter((h) => h.length > 1)),
  ).slice(0, 15)

  return {
    hook: clip(raw.hook, 160),
    slides,
    caption: raw.caption.trim().slice(0, 2000),
    hashtags,
    suggested_channel: raw.suggested_channel,
    rationale: raw.rationale.trim(),
  }
}

export async function generateContent(input: GenerateInput): Promise<GeneratedContent> {
  const e = env()
  const client = new Anthropic({ apiKey: e.ANTHROPIC_API_KEY })
  const { system, user } = buildPrompt(input)
  const playbooks = await loadSkills(input.intent)

  const message = await client.messages.parse({
    model: e.ANTHROPIC_MODEL,
    max_tokens: 4000,
    // Playbooks primeiro e em cache (iguais entre marcas e pedidos); depois o contexto da marca.
    system: [
      { type: 'text', text: playbooks.text, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: system },
    ],
    messages: [{ role: 'user', content: user }],
    output_config: { format: zodOutputFormat(outputSchema) },
  })

  if (!message.parsed_output) {
    throw new Error(`O modelo não devolveu um resultado válido (stop_reason: ${message.stop_reason}).`)
  }
  return { ...normalize(message.parsed_output, input.format), model: e.ANTHROPIC_MODEL, skills: playbooks.skills }
}
