import Link from 'next/link'
import { Suspense } from 'react'
import { selectBrand, signOut } from '@/app/actions'
import { NavRail } from '@/components/nav-links'
import { getActiveBrand, getBrands } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'

/** Número de conteúdos por rever na marca ativa, sobre o ícone da Revisão. */
async function DraftsBadge() {
  const brands = await getBrands()
  if (brands.length === 0) return null
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { count } = await supabase
    .from('content_items')
    .select('id', { count: 'exact', head: true })
    .eq('brand_id', brand.id)
    .eq('status', 'draft')
  if (!count) return null
  return (
    <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff5b3a] px-1 text-[10px] font-bold text-white">
      {count}
    </span>
  )
}

/** Aviso no topo quando alguma conta da Meta precisa de voltar a ser ligada (cron de tokens). */
async function ReconnectBanner() {
  const supabase = await supabaseServer()
  const { data } = await supabase.from('accounts').select('platform, username, external_id').eq('status', 'needs_reconnect')
  if (!data?.length) return null
  const names = data.map((a) => `${a.platform === 'instagram' ? 'Instagram' : 'Facebook'} ${a.username ?? a.external_id}`).join(', ')
  return (
    <div className="border-b border-[#f3c7c2] bg-[#fdecea] px-4 py-2 text-[13px] text-[#8c1d18]">
      É preciso voltar a ligar: {names}. As publicações destas contas ficam paradas até lá.{' '}
      <Link href="/marca" className="font-semibold underline">Ir a Marca</Link>
    </div>
  )
}

/** Menu da marca no fundo da barra: trocar de marca, ir às definições, sair. */
async function BrandMenu() {
  const brands = await getBrands()
  const active = brands.length ? (await getActiveBrand()).brand : null
  const initial = (active?.name ?? '?').trim().charAt(0).toUpperCase()
  return (
    <details className="group relative">
      <summary
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full border-[1.5px] border-[#C9A227] bg-[#14110F] text-xs font-semibold text-[#C9A227] [&::-webkit-details-marker]:hidden"
        title={active?.name ?? 'Marca'}
      >
        {initial}
      </summary>
      <div className="card absolute bottom-0 left-12 z-30 w-64 space-y-3 p-4 shadow-xl max-md:bottom-auto max-md:left-auto max-md:right-0 max-md:top-12">
        {brands.length > 1 ? (
          <form action={selectBrand} className="space-y-2">
            <label className="label" htmlFor="brand_id">Marca</label>
            <select id="brand_id" name="brand_id" defaultValue={active?.id} className="input">
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <button className="btn-ghost w-full" type="submit">Mudar de marca</button>
          </form>
        ) : (
          <p className="font-semibold">{active?.name ?? 'Sem marca'}</p>
        )}
        <div className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
          <Link href="/marca" className="text-muted hover:text-ink">Definições da marca</Link>
          <form action={signOut}>
            <button className="text-muted hover:text-ink" type="submit">Sair</button>
          </form>
        </div>
      </div>
    </details>
  )
}

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-screen flex-col md:h-screen md:flex-row md:overflow-hidden">
      <aside className="flex shrink-0 items-center gap-3 bg-ink px-3 py-2 md:w-[68px] md:flex-col md:px-0 md:py-4">
        <Link href="/conteudos" className="grid size-9 place-items-center rounded-[10px] bg-paper font-serif text-[22px] text-ink md:mb-4" title="Content Studio">
          C
        </Link>
        <NavRail
          badge={
            <Suspense fallback={null}>
              <DraftsBadge />
            </Suspense>
          }
        />
        <div className="ml-auto md:ml-0 md:mt-auto">
          <Suspense fallback={<div className="size-9 rounded-full bg-ink-2" />}>
            <BrandMenu />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1 md:overflow-y-auto">
        <Suspense fallback={null}>
          <ReconnectBanner />
        </Suspense>
        {children}
      </main>
    </div>
  )
}
