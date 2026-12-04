import Link from 'next/link'
import { Suspense } from 'react'
import { ChannelBadge, Empty, Page as Shell, PageHeader, Skeleton, STATUS_STYLE } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import { daysAgoIso, TIMEZONE } from '@/lib/time'
import type { Channel, Publication } from '@/lib/types'

type Row = Publication & { content_item: { id: string; hook: string; channel: Channel | null; asset_urls: string[] } }

const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date(iso))
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('pt-PT', { timeZone: TIMEZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso))
const timeLabel = (iso: string) => new Intl.DateTimeFormat('pt-PT', { timeZone: TIMEZONE, timeStyle: 'short' }).format(new Date(iso))

async function Calendar() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const from = daysAgoIso(14)
  const { data } = await supabase
    .from('publications')
    .select('*, content_item:content_items!inner(id, hook, channel, asset_urls, brand_id)')
    .eq('content_item.brand_id', brand.id)
    .in('status', ['scheduled', 'publishing', 'published', 'failed'])
    .gte('scheduled_at', from)
    .order('scheduled_at')
    .limit(200)
  const rows = (data ?? []) as Row[]
  if (rows.length === 0) return <Empty>Sem publicações nas últimas 2 semanas nem agendadas.</Empty>

  const groups = new Map<string, Row[]>()
  for (const r of rows) {
    const k = dayKey(r.published_at ?? r.scheduled_at)
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const today = dayKey(new Date().toISOString())

  return (
    <div className="space-y-7">
      {[...groups.entries()].map(([k, items]) => (
        <section key={k}>
          <h2 className={`mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] ${k === today ? 'text-accent' : 'text-muted'}`}>
            {dayLabel(items[0].published_at ?? items[0].scheduled_at)}
            {k === today ? ' · hoje' : ''}
          </h2>
          <div className="card divide-y divide-line overflow-hidden">
            {items.map((r) => (
              <Link key={r.id} href={`/conteudos/${r.content_item.id}`} className="flex items-center gap-3.5 px-4 py-3 hover:bg-[#faf9f6]">
                {r.content_item.asset_urls[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.content_item.asset_urls[0]} alt="" className="aspect-[4/5] w-11 rounded-[5px] object-cover" />
                ) : null}
                <span className="w-14 font-semibold tabular-nums">{timeLabel(r.published_at ?? r.scheduled_at)}</span>
                <span className="min-w-0 flex-1 truncate">{r.content_item.hook}</span>
                {r.content_item.channel ? <ChannelBadge channel={r.content_item.channel} /> : null}
                <span className="w-20 text-xs capitalize text-muted max-sm:hidden">{r.platform}</span>
                <span
                  className={`badge ${
                    r.status === 'published'
                      ? STATUS_STYLE.published
                      : r.status === 'failed'
                        ? STATUS_STYLE.failed
                        : STATUS_STYLE.scheduled
                  }`}
                >
                  {r.status === 'published' ? 'Publicado' : r.status === 'failed' ? 'Falhou' : 'Agendado'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export default function Page() {
  return (
    <Shell>
      <PageHeader title="Calendário" eyebrow="Últimas 2 semanas e tudo o que está agendado" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Calendar />
      </Suspense>
    </Shell>
  )
}
