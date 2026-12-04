// Gera previews locais dos slides (sem Supabase): npx tsx scripts/preview-slides.tsx
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { SLIDE_HEIGHT, SLIDE_WIDTH, SlideTemplate } from '../src/lib/carousel/template'
import type { BrandColors, Slide } from '../src/lib/types'

const colors: BrandColors = { background: '#14110F', surface: '#211C18', text: '#F7F1E8', accent: '#C9A227', muted: '#B5A999' }
const slides: Slide[] = [
  { kind: 'cover', heading: 'Porque é que tocas bem em casa e mal à frente dos outros', body: '' },
  { kind: 'content', heading: 'Não é falta de talento', body: 'Em casa tocas em modo automático. À frente de alguém, o cérebro passa a vigiar cada nota — e é aí que os dedos tropeçam.' },
  { kind: 'content', heading: 'Treina o "primeiro take"', body: 'Uma vez por dia, grava-te a tocar a peça do início ao fim, sem parar e sem repetir. É o ensaio mais parecido com um recital.' },
  { kind: 'cta', heading: 'Queres preparar o teu primeiro recital?', body: 'Guarda este post e envia-o a quem também tem medo de tocar para os outros.' },
]
const dir = path.join(process.cwd(), 'assets', 'fonts')
const read = async (f: string) => { const b = await readFile(path.join(dir, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }

async function main() {
  const fonts = [
    { name: 'Inter', data: await read('inter-latin-400-normal.woff'), weight: 400 as const, style: 'normal' as const },
    { name: 'Inter', data: await read('inter-latin-600-normal.woff'), weight: 600 as const, style: 'normal' as const },
    { name: 'Playfair Display', data: await read('playfair-display-latin-700-normal.woff'), weight: 700 as const, style: 'normal' as const },
  ]
  const out = process.argv[2] ?? '/tmp/slides-preview'
  await mkdir(out, { recursive: true })
  for (const [i, s] of slides.entries()) {
    const png = await new ImageResponse(
      <SlideTemplate slide={s} index={i} total={slides.length} colors={colors} brandName="Piano Passion Academy" handle="pianopassionacademy" cta="Aula experimental grátis" />,
      { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, fonts },
    ).arrayBuffer()
    const jpg = await sharp(Buffer.from(png)).jpeg({ quality: 90 }).toBuffer()
    await writeFile(path.join(out, `slide-${i + 1}.jpg`), jpg)
  }
  console.log('ok', out)
}
main().catch((e) => { console.error(e); process.exit(1) })
