import 'server-only'
import { renderAllSlides } from '@/lib/carousel/render'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { Brand, Slide } from '@/lib/types'

const BUCKET = 'slides'

/**
 * Renderiza os slides, carrega-os para o bucket público e devolve os URLs por ordem.
 * Cada renderização usa uma pasta nova (evita cache antiga) e apaga a anterior.
 */
export async function renderAndUpload(brand: Brand, contentItemId: string, slides: Slide[]): Promise<string[]> {
  const admin = supabaseAdmin()
  const images = await renderAllSlides(brand, slides)
  const prefix = `${brand.id}/${contentItemId}`
  const version = Date.now().toString(36)

  const urls: string[] = []
  for (const [i, img] of images.entries()) {
    const path = `${prefix}/${version}/slide-${String(i + 1).padStart(2, '0')}.jpg`
    const { error } = await admin.storage.from(BUCKET).upload(path, img, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: true,
    })
    if (error) throw new Error(`Falha ao carregar o slide ${i + 1}: ${error.message}`)
    urls.push(admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl)
  }

  // Limpa versões antigas deste conteúdo (não crítico se falhar).
  try {
    const { data: folders } = await admin.storage.from(BUCKET).list(prefix)
    for (const f of folders ?? []) {
      if (f.name === version) continue
      const { data: files } = await admin.storage.from(BUCKET).list(`${prefix}/${f.name}`)
      const paths = (files ?? []).map((x) => `${prefix}/${f.name}/${x.name}`)
      if (paths.length) await admin.storage.from(BUCKET).remove(paths)
    }
  } catch {
    /* ignora */
  }
  return urls
}
