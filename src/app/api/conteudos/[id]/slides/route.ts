import type { NextRequest } from 'next/server'
import { supabaseServer } from '@/lib/supabase/server'
import { createZip } from '@/lib/zip'

/** Descarrega os slides de um conteúdo num ZIP (o proxy exige sessão; o RLS garante que é da utilizadora). */
export async function GET(_req: NextRequest, ctx: RouteContext<'/api/conteudos/[id]/slides'>) {
  const { id } = await ctx.params
  const supabase = await supabaseServer()
  const { data: item } = await supabase.from('content_items').select('id, hook, asset_urls').eq('id', id).maybeSingle()
  if (!item) return new Response('Conteúdo não encontrado.', { status: 404 })
  const urls = (item.asset_urls ?? []) as string[]
  if (urls.length === 0) return new Response('Este conteúdo ainda não tem slides.', { status: 404 })

  const files = await Promise.all(
    urls.map(async (url, i) => {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) throw new Error(`Slide ${i + 1}: HTTP ${res.status}`)
      return { name: `slide-${String(i + 1).padStart(2, '0')}.jpg`, data: new Uint8Array(await res.arrayBuffer()) }
    }),
  ).catch((err: Error) => err)
  if (files instanceof Error) return new Response(`Não foi possível ler os slides: ${files.message}`, { status: 502 })

  const slug = slugify(String(item.hook)) || 'slides'
  return new Response(createZip(files), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${slug}.zip"`,
      'Cache-Control': 'private, no-store',
    },
  })
}

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
}
