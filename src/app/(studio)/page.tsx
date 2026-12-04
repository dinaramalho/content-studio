import Link from 'next/link'
import { Suspense } from 'react'
import { QuickGenerateForm } from '@/components/generate-form'
import { PageHeader, Skeleton, StatusBadge } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'
import { STATUS_LABEL, type ContentStatus } from '@/lib/types'

async function Dashboard() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const [{ data: items }, { data: upcoming }, { count: ideas }] = await Promise.all([
    supabase.from('content_items').select('status').eq('brand_id', brand.id),
    supabase
      .from('publications')
      .select('id, platform, scheduled_at, content_item:content_items!inner(id, hook, brand_id, status)')
      .eq('status', 'scheduled')
      .eq('content_item.brand_id', brand.id)
      .order('scheduled_at')
      .limit(6),
    supabase.from('ideas').select('id', { count: 'exact', head: true }).eq('brand_id', brand.id).eq('status', 'new'),
  ])

  const counts = (items ?? []).reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.status]: (acc[i.status] ?? 0) + 1 }), {})
  const tiles: { status: ContentStatus; href: string }[] = [
    { status: 'draft', href: '/conteudos?estado=draft' },
    { status: 'approved', href: '/conteudos?estado=approved' },
    { status: 'scheduled', href: '/calendario' },
    { status: 'published', href: '/resultados' },
  ]

  return (
    <>
      <PageHeader title={brand.name} subtitle="O que há para fazer hoje." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Link href="/ideias" className="card p-4 hover:border-stone-400">
          <div className="text-3xl font-semibold">{ideas ?? 0}</div>
          <div className="text-sm text-stone-500">Ideias novas</div>
        </Link>
        {tiles.map((t) => (
          <Link key={t.status} href={t.href} className="card p-4 hover:border-stone-400">
            <div className="text-3xl font-semibold">{counts[t.status] ?? 0}</div>
            <div className="text-sm text-stone-500">{STATUS_LABEL[t.status]}</div>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-semibold">Criar agora</h2>
          <QuickGenerateForm brandId={brand.id} />
        </section>
        <section>
          <h2 className="mb-3 font-semibold">Próximas publicações</h2>
          <div className="card divide-y divide-line">
            {(upcoming ?? []).length === 0 ? (
              <p className="p-5 text-sm text-stone-500">Nada agendado.</p>
            ) : (
              (upcoming ?? []).map((p) => {
                const ci = p.content_item as unknown as { id: string; hook: string; status: ContentStatus }
                return (
                  <Link key={p.id} href={`/conteudos/${ci.id}`} className="flex items-center gap-3 p-4 hover:bg-soft">
                    <div className="w-32 shrink-0 text-xs text-stone-500">{formatLisbon(p.scheduled_at)}</div>
                    <div className="min-w-0 flex-1 truncate text-sm">{ci.hook}</div>
                    <span className="text-xs text-stone-500">{p.platform}</span>
                    <StatusBadge status={ci.status} />
                  </Link>
                )
              })
            )}
          </div>
        </section>
      </div>
    </>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Dashboard />
    </Suspense>
  )
}
