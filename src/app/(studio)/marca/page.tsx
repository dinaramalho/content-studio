import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { addLearning, discoverMetaAccounts, saveBrand, toggleLearning } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { Page as Shell, PageHeader, Skeleton } from '@/components/ui'
import { BRAND_COOKIE, getBrands } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import type { Brand, BrandColors } from '@/lib/types'

const DEFAULT_COLORS: BrandColors = { background: '#14110F', surface: '#211C18', text: '#F7F1E8', accent: '#C9A227', muted: '#B5A999' }

const NEW_BRAND: Omit<Brand, 'id' | 'slug'> = {
  name: 'Piano Passion Academy',
  language: 'pt-PT',
  handle: '',
  voice: '',
  audience: '',
  pillars: '',
  offer: '',
  cta: '',
  colors: DEFAULT_COLORS,
  ig_user_id: null,
  fb_page_id: null,
}

const COLOR_FIELDS: { key: keyof BrandColors; label: string }[] = [
  { key: 'background', label: 'Fundo' },
  { key: 'surface', label: 'Superfície' },
  { key: 'text', label: 'Texto' },
  { key: 'accent', label: 'Destaque' },
  { key: 'muted', label: 'Secundário' },
]

function BrandForm({ brand }: { brand: Partial<Brand> & Omit<Brand, 'id' | 'slug'> }) {
  return (
    <ActionForm action={saveBrand} className="card space-y-4 p-5">
      {brand.id ? <input type="hidden" name="id" value={brand.id} /> : null}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <label className="label" htmlFor="name">Nome</label>
          <input id="name" name="name" defaultValue={brand.name} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="language">Língua dos conteúdos</label>
          <select id="language" name="language" defaultValue={brand.language} className="input">
            <option value="pt-PT">Português (PT)</option>
            <option value="en">Inglês</option>
            <option value="es">Espanhol</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="voice">Tom de voz</label>
        <textarea id="voice" name="voice" defaultValue={brand.voice} className="input min-h-20" placeholder="Ex.: calorosa, próxima, de professora experiente; tratamento por tu; humor leve." />
      </div>
      <div>
        <label className="label" htmlFor="audience">Público-alvo</label>
        <textarea id="audience" name="audience" defaultValue={brand.audience} className="input min-h-20" placeholder="Quem é, o que quer, o que a trava." />
      </div>
      <div>
        <label className="label" htmlFor="pillars">Pilares de conteúdo (um por linha)</label>
        <textarea id="pillars" name="pillars" defaultValue={brand.pillars} className="input min-h-24" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="offer">Oferta principal</label>
          <input id="offer" name="offer" defaultValue={brand.offer} className="input" placeholder="Ex.: aulas particulares de piano ao domicílio" />
        </div>
        <div>
          <label className="label" htmlFor="cta">CTA (botão no último slide)</label>
          <input id="cta" name="cta" defaultValue={brand.cta} maxLength={40} className="input" placeholder="Ex.: Marca a aula experimental" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="label" htmlFor="handle">@ do Instagram</label>
          <input id="handle" name="handle" defaultValue={brand.handle ?? ''} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="ig_user_id">ID da conta Instagram</label>
          <input id="ig_user_id" name="ig_user_id" defaultValue={brand.ig_user_id ?? ''} className="input" placeholder="1784…" />
        </div>
        <div>
          <label className="label" htmlFor="fb_page_id">ID da página Facebook</label>
          <input id="fb_page_id" name="fb_page_id" defaultValue={brand.fb_page_id ?? ''} className="input" />
        </div>
      </div>
      <fieldset>
        <span className="label">Cores dos slides</span>
        <div className="flex flex-wrap gap-4">
          {COLOR_FIELDS.map((c) => (
            <label key={c.key} className="flex items-center gap-2 text-sm">
              <input type="color" name={`color_${c.key}`} defaultValue={brand.colors[c.key]} className="h-9 w-12 cursor-pointer rounded border border-line" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton pendingText="A guardar…">{brand.id ? 'Guardar marca' : 'Criar marca'}</SubmitButton>
    </ActionForm>
  )
}

async function BrandSettings({ searchParams }: { searchParams: Promise<{ nova?: string }> }) {
  const { nova } = await searchParams
  const brands = await getBrands()
  const wanted = (await cookies()).get(BRAND_COOKIE)?.value
  const brand = nova ? undefined : (brands.find((b) => b.id === wanted) ?? brands[0])

  if (!brand) {
    return (
      <>
        <p className="mb-4 text-sm text-muted">
          {brands.length === 0 ? 'Começa por criar a primeira marca.' : 'Nova marca.'} Quanto mais detalhe no tom de voz, público e
          pilares, melhores os conteúdos.
        </p>
        <BrandForm brand={NEW_BRAND} />
      </>
    )
  }

  const supabase = await supabaseServer()
  const { data: learnings } = await supabase
    .from('learnings')
    .select('*')
    .eq('brand_id', brand.id)
    .order('created_at', { ascending: false })

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <BrandForm brand={brand} />
      <aside className="space-y-4">
        <div className="card p-5">
          <h2 className="font-serif text-2xl">Aprendizagens</h2>
          <p className="mt-1 text-xs text-muted">
            Regras que o Claude segue ao gerar. Entram aqui quando rejeitas um conteúdo com comentário, ou à mão.
          </p>
          <form action={addLearning} className="mt-3 flex gap-2">
            <input type="hidden" name="brand_id" value={brand.id} />
            <input name="text" className="input" placeholder="Ex.: nunca prometer resultados em X semanas" />
            <button className="btn-ghost" type="submit">+</button>
          </form>
          <ul className="mt-3 space-y-2">
            {(learnings ?? []).map((l) => (
              <li key={l.id} className={`flex items-start gap-2 text-sm ${l.active ? '' : 'text-faint line-through'}`}>
                <span className="min-w-0 flex-1">{l.text}</span>
                <form action={toggleLearning}>
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="active" value={String(l.active)} />
                  <button className="text-xs text-muted hover:text-ink" type="submit">{l.active ? 'desativar' : 'ativar'}</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
        <ActionForm action={discoverMetaAccounts} className="card space-y-2 p-5 [&_p]:whitespace-pre-line">
          <h2 className="font-serif text-2xl">Ligações à Meta</h2>
          <p className="text-xs text-muted">Lista as páginas e contas de Instagram a que o token tem acesso, com os IDs para preencher ao lado.</p>
          <SubmitButton className="btn-ghost w-full" pendingText="A consultar a Meta…">Detetar contas</SubmitButton>
        </ActionForm>
        <a href="/marca?nova=1" className="btn-ghost w-full">+ Nova marca</a>
      </aside>
    </div>
  )
}

export default function Page(props: PageProps<'/marca'>) {
  return (
    <Shell>
      <PageHeader title="Marca" eyebrow="Tom de voz, público, cores e ligações à Meta" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <BrandSettings searchParams={props.searchParams as Promise<{ nova?: string }>} />
      </Suspense>
    </Shell>
  )
}
