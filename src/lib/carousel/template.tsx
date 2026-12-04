import type { BrandColors, Slide } from '@/lib/types'

export const SLIDE_WIDTH = 1080
export const SLIDE_HEIGHT = 1350 // 4:5, o formato que ocupa mais ecrã no feed do Instagram

type Props = {
  slide: Slide
  index: number
  total: number
  colors: BrandColors
  brandName: string
  handle: string | null
  cta: string
  language?: string
}

/** Tamanho do título ajustado ao comprimento (o Satori não faz auto-fit). */
export function headingSize(text: string, kind: Slide['kind']): number {
  const len = text.length
  if (kind === 'cover') return len <= 30 ? 104 : len <= 55 ? 88 : len <= 80 ? 74 : 62
  return len <= 30 ? 76 : len <= 60 ? 64 : len <= 90 ? 56 : 48
}

function Progress({ index, total, colors }: { index: number; total: number; colors: BrandColors }) {
  if (total < 2) return null
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          style={{
            width: i === index ? 44 : 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: i === index ? colors.accent : colors.muted,
            opacity: i === index ? 1 : 0.35,
          }}
        />
      ))}
    </div>
  )
}

/**
 * As fontes incluídas cobrem o alfabeto latino e a pontuação comum.
 * Emojis e símbolos fora disso fariam o renderizador ir buscar fontes à internet: removemos/substituímos.
 */
export function sanitizeSlideText(text: string): string {
  return text
    .replace(/[→⟶➜➡]/g, '›')
    .replace(/[←⟵⬅]/g, '‹')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/[\u200D\uFE0F]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

export function SlideTemplate({ slide: rawSlide, index, total, colors, brandName, handle, cta: rawCta, language = 'pt-PT' }: Props) {
  const slide = { ...rawSlide, heading: sanitizeSlideText(rawSlide.heading), body: sanitizeSlideText(rawSlide.body) }
  const cta = sanitizeSlideText(rawCta)
  const isCover = slide.kind === 'cover'
  const isCta = slide.kind === 'cta'
  const label = handle ? `@${handle.replace(/^@/, '')}` : brandName

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: colors.background,
        color: colors.text,
        padding: '96px 92px 84px',
        fontFamily: 'Inter',
      }}
    >
      {/* topo */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 30, letterSpacing: 4, textTransform: 'uppercase', color: colors.muted, fontWeight: 600 }}>
          {brandName}
        </div>
        {total > 1 && !isCover ? (
          <div style={{ display: 'flex', fontSize: 30, color: colors.muted }}>
            {String(index + 1).padStart(2, '0')}/{String(total).padStart(2, '0')}
          </div>
        ) : null}
      </div>

      {/* corpo */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          justifyContent: isCover ? 'flex-end' : 'center',
          paddingBottom: isCover ? 40 : 0,
        }}
      >
        <div style={{ display: 'flex', width: 120, height: 8, backgroundColor: colors.accent, marginBottom: 48, borderRadius: 4 }} />
        <div
          style={{
            display: 'flex',
            fontFamily: 'Playfair Display',
            fontWeight: 700,
            fontSize: headingSize(slide.heading, slide.kind),
            lineHeight: 1.12,
            letterSpacing: -1,
          }}
        >
          {slide.heading}
        </div>
        {slide.body ? (
          <div
            style={{
              display: 'flex',
              marginTop: 40,
              fontSize: slide.body.length > 200 ? 36 : 42,
              lineHeight: 1.45,
              color: colors.text,
              opacity: 0.88,
            }}
          >
            {slide.body}
          </div>
        ) : null}
        {isCta && cta ? (
          <div style={{ display: 'flex', marginTop: 56 }}>
            <div
              style={{
                display: 'flex',
                backgroundColor: colors.accent,
                color: colors.background,
                fontSize: 36,
                fontWeight: 600,
                padding: '22px 40px',
                borderRadius: 999,
              }}
            >
              {cta}
            </div>
          </div>
        ) : null}
      </div>

      {/* rodapé */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 30, color: colors.muted }}>{label}</div>
        {isCover && total > 1 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, color: colors.accent, fontWeight: 600 }}>
            {language.startsWith('pt') ? 'Desliza' : language.startsWith('es') ? 'Desliza' : 'Swipe'}
            <svg width="44" height="24" viewBox="0 0 44 24">
              <path d="M2 12 H38 M28 3 L40 12 L28 21" stroke={colors.accent} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        ) : (
          <Progress index={index} total={total} colors={colors} />
        )}
      </div>
    </div>
  )
}
