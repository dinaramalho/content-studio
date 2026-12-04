import { Suspense } from 'react'
import { selectBrand, signOut } from '@/app/actions'
import { NavLinks } from '@/components/nav-links'
import { getBrands, getActiveBrand } from '@/lib/data'

async function BrandSwitcher() {
  const brands = await getBrands()
  if (brands.length === 0) return null
  const { brand } = await getActiveBrand()
  return (
    <form action={selectBrand} className="space-y-2">
      <label className="label" htmlFor="brand_id">Marca</label>
      <select id="brand_id" name="brand_id" defaultValue={brand.id} className="input">
        {brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <button className="btn-ghost w-full text-xs" type="submit">Mudar</button>
    </form>
  )
}

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
      <aside className="border-b border-line p-4 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="mb-4 font-serif text-xl font-semibold">Content Studio</div>
        <NavLinks />
        <div className="mt-6 hidden md:block">
          <Suspense fallback={<div className="h-24 animate-pulse rounded-lg bg-soft" />}>
            <BrandSwitcher />
          </Suspense>
        </div>
        <form action={signOut} className="mt-6 hidden md:block">
          <button className="text-xs text-stone-500 hover:text-ink" type="submit">Sair</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}
