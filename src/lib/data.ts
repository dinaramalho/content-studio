import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase/server'
import type { Brand } from '@/lib/types'

export const BRAND_COOKIE = 'cs_brand'

export async function getBrands(): Promise<Brand[]> {
  const supabase = await supabaseServer()
  const { data, error } = await supabase.from('brands').select('*').order('created_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as Brand[]
}

/** Marca ativa (cookie) — ou a primeira. Sem marcas, manda criar uma. */
export async function getActiveBrand(): Promise<{ brand: Brand; brands: Brand[] }> {
  const brands = await getBrands()
  if (brands.length === 0) redirect('/marca?nova=1')
  const wanted = (await cookies()).get(BRAND_COOKIE)?.value
  const brand = brands.find((b) => b.id === wanted) ?? brands[0]
  return { brand, brands }
}

export async function getLearnings(brandId: string, limit = 25): Promise<string[]> {
  const supabase = await supabaseServer()
  const { data } = await supabase
    .from('learnings')
    .select('text')
    .eq('brand_id', brandId)
    .eq('active', true)
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []).map((l) => l.text as string)
}

export async function getRecentHooks(brandId: string, limit = 12): Promise<string[]> {
  const supabase = await supabaseServer()
  const { data } = await supabase
    .from('content_items')
    .select('hook')
    .eq('brand_id', brandId)
    .neq('status', 'rejected')
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []).map((r) => r.hook as string).filter(Boolean)
}
