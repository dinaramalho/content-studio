import Link from 'next/link'
import { Suspense } from 'react'
import { ChannelBadge, Empty, PageHeader, Skeleton, StatusBadge } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'
import { STATUS_LABEL, type ContentItem, type ContentStatus } from '@/lib/types'

const TABS: ContentStatus[] = ['draft', 'approved', 'scheduled', 'published', 'failed', 'rejected']

async function List({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { estado } = await searchParams
  const status: ContentStatus = TABS.includes(estado as ContentStatus) ? (estado as ContentStatus) : 'draft'
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { data } = await supabase
    .from('content_items')
    .select('*')
    .eq('brand_id', brand.id)
    .eq('status', status)
    .order('updated_at', { ascending: false })
    .limit(60)
  const items = (data ?? []) as ContentItem[]

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t}
            href={`/conteudos?estado=${t}`}
            className={`rounded-full px-3 py-1 text-sm ${t === status ? 'bg-ink text-white' : 'bg-white text-stone-600 ring-1 ring-line hover:bg-soft'}`}
          >
            {STATUS_LABEL[t]}
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <Empty>Nada aqui.</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Link key={item.id} href={`/conteudos/${item.id}`} className="card overflow-hidden hover:border-stone-400">
              {item.asset_urls[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.asset_urls[0]} alt="" className="aspect-[4/5] w-full object-cover" />
              ) : (
                <div className="aspect-[4/5] w-full bg-soft" />
              )}
              <div className="space-y-2 p-3">
                <p className="line-clamp-2 text-sm font-medium">{item.hook}</p>
                <div className="flex flex-wrap gap-1">
                  <StatusBadge status={item.status} />
                  {item.channel ? (
                    <ChannelBadge channel={item.channel} />
                  ) : item.suggested_channel ? (
                    <ChannelBadge channel={item.suggested_channel} prefix="sugere: " />
                  ) : null}
                </div>
                <p className="text-xs text-stone-400">
                  {item.format === 'carousel' ? `${item.slides.length} slides` : 'Imagem'} · {formatLisbon(item.updated_at, false)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

export default function Page(props: PageProps<'/conteudos'>) {
  return (
    <>
      <PageHeader title="Revisão" subtitle="Revê, decide o canal (orgânico, pago ou ambos) e agenda." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <List searchParams={props.searchParams as Promise<{ estado?: string }>} />
      </Suspense>
    </>
  )
}
