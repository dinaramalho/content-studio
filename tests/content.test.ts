import { describe, expect, it } from 'vitest'
import { buildPrompt, normalize } from '@/lib/ai/generate'
import { sanitizeSlideText } from '@/lib/carousel/template'
import { isBoostCandidate, median, weightedEngagement } from '@/lib/stats'
import { buildCaption, type Brand } from '@/lib/types'

const brand: Brand = {
  id: 'b', name: 'Piano Passion Academy', slug: 'ppa', language: 'pt-PT', handle: 'ppa', voice: 'calorosa', audience: 'adultos',
  pillars: 'técnica', offer: 'aulas', cta: 'Marca a aula', ig_user_id: null, fb_page_id: null,
  colors: { background: '#000000', surface: '#111111', text: '#ffffff', accent: '#c9a227', muted: '#999999' },
}

describe('normalize', () => {
  const raw = {
    hook: 'Gancho',
    slides: [
      { kind: 'content' as const, heading: 'A', body: '' },
      { kind: 'content' as const, heading: 'B', body: 'x'.repeat(500) },
      { kind: 'content' as const, heading: '', body: '' },
      { kind: 'content' as const, heading: 'C', body: '' },
    ],
    caption: ' Legenda ',
    hashtags: ['#piano', 'piano', 'aulas de piano', '#x'],
    suggested_channel: 'both' as const,
    rationale: 'porque sim',
  }
  it('força capa → conteúdo → CTA, remove vazios e corta texto longo', () => {
    const n = normalize(raw, 'carousel')
    expect(n.slides.map((s) => s.kind)).toEqual(['cover', 'content', 'cta'])
    expect(n.slides[1].body.length).toBeLessThanOrEqual(320)
    expect(n.caption).toBe('Legenda')
  })
  it('hashtags sem # nem espaços e sem duplicados', () => {
    expect(normalize(raw, 'carousel').hashtags).toEqual(['piano', 'aulasdepiano'])
  })
  it('imagem única = 1 slide de capa', () => {
    const n = normalize(raw, 'single_image')
    expect(n.slides).toHaveLength(1)
    expect(n.slides[0].kind).toBe('cover')
  })
})

describe('prompt', () => {
  it('pede PT-PT e inclui aprendizagens e pedido de revisão', () => {
    const { system, user } = buildPrompt({
      brand, intent: 'organic', format: 'carousel', idea: { title: 'Medo de palco', notes: '' }, learnings: ['Sem promessas de prazos'], recentHooks: [],
      revision: { previous: { hook: 'h', slides: [{ kind: 'cover', heading: 'x', body: '' }], caption: 'c' }, instructions: 'mais curto' },
    })
    expect(system).toMatch(/PT-PT/)
    expect(user).toMatch(/Sem promessas de prazos/)
    expect(user).toMatch(/mais curto/)
  })
})

describe('legenda e slides', () => {
  it('junta hashtags no fim e respeita 2200 caracteres', () => {
    expect(buildCaption('Olá', ['piano', '#aulas'])).toBe('Olá\n\n#piano #aulas')
    expect(buildCaption('a'.repeat(3000), []).length).toBe(2200)
  })
  it('remove emojis e troca setas que as fontes não têm', () => {
    expect(sanitizeSlideText('Toca já 🎹 → agora')).toBe('Toca já › agora')
  })
})

describe('estatísticas', () => {
  it('mediana', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(median([])).toBeNull()
  })
  it('envolvimento ponderado e candidatos a boost', () => {
    expect(weightedEngagement({ reach: 1000, saves: 10, shares: 5, comments: 4, likes: 20 })).toBeCloseTo(4.4)
    expect(weightedEngagement({ reach: 0, saves: 1, shares: 1, comments: 1, likes: 1 })).toBeNull()
    expect(isBoostCandidate(5, 4, 5)).toBe(true)
    expect(isBoostCandidate(5, 4, 4)).toBe(false)
  })
})

describe('intenção no prompt', () => {
  it('pago pede criativo de anúncio, orgânico pede valor para guardar/partilhar', () => {
    const base = { brand, format: 'carousel' as const, idea: { title: 'x', notes: '' }, learnings: [], recentHooks: [] }
    expect(buildPrompt({ ...base, intent: 'paid' }).user).toMatch(/ANÚNCIO/)
    expect(buildPrompt({ ...base, intent: 'organic' }).user).toMatch(/ORGÂNICO/)
  })
})
