import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { SLIDE_HEIGHT, SLIDE_WIDTH, SlideTemplate } from './template'
import type { Brand, Slide } from '@/lib/types'

type Font = { name: string; data: ArrayBuffer; weight: 400 | 600 | 700; style: 'normal' }

let fontsPromise: Promise<Font[]> | undefined

function loadFonts(): Promise<Font[]> {
  fontsPromise ??= (async () => {
    const dir = path.join(process.cwd(), 'assets', 'fonts')
    const read = async (file: string) => {
      const buf = await readFile(path.join(dir, file))
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
    }
    return [
      { name: 'Inter', data: await read('inter-latin-400-normal.woff'), weight: 400, style: 'normal' },
      { name: 'Inter', data: await read('inter-latin-600-normal.woff'), weight: 600, style: 'normal' },
      { name: 'Playfair Display', data: await read('playfair-display-latin-700-normal.woff'), weight: 700, style: 'normal' },
    ]
  })()
  return fontsPromise
}

/** Renderiza um slide para JPEG (o Instagram só aceita JPEG na API). */
export async function renderSlideJpeg(brand: Brand, slide: Slide, index: number, total: number): Promise<Buffer> {
  const fonts = await loadFonts()
  const png = await new ImageResponse(
    (
      <SlideTemplate
        slide={slide}
        index={index}
        total={total}
        colors={brand.colors}
        brandName={brand.name}
        handle={brand.handle}
        cta={brand.cta}
        language={brand.language}
      />
    ),
    { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, fonts },
  ).arrayBuffer()

  return sharp(Buffer.from(png)).jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer()
}

export async function renderAllSlides(brand: Brand, slides: Slide[]): Promise<Buffer[]> {
  const out: Buffer[] = []
  for (const [i, s] of slides.entries()) out.push(await renderSlideJpeg(brand, s, i, slides.length))
  return out
}
