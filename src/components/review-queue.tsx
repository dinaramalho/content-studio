import Link from 'next/link'
import { ChannelBadge } from '@/components/ui'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'
import { STATUS_LABEL, type ContentItem, type ContentStatus } from '@/lib/types'

export const QUEUE_TABS: ContentStatus[] = ['draft', 'approved', 'scheduled', 'published', 'failed', 'rejected']

export function parseStatus(value: string | undefined, fallback: ContentStatus = 'draft'): ContentStatus {
  return QUEUE_TABS.includes(value as ContentStatus) ? (value as ContentStatus) : fallback
}

type QueueItem = Pick<ContentItem, 'id' | 'hook' | 'status' | 'channel' | 'suggested_channel' | 'format' | 'slides' | 'asset_urls' | 'updated_at'>

/** Fila da revisão: separadores por estado e a lista de conteúdos da marca. */
export async function ReviewQueue({ brandId, status, activeId }: { brandId: string; status: ContentStatus; activeId?: string }) {
  const supabase = await supabaseServer()
  const [{ data: all }, { data }] = await Promise.all([
    supabase.from('content_items').select('status').eq('brand_id', brandId),
    supabase
      .from('content_items')
      .select('id, hook, status, channel, suggested_channel, format, slides, asset_urls, updated_at')
      .eq('brand_id', brandId)
      .eq('status', status)
      .order('updated_at', { ascending: false })
      .limit(60),
  ])
  const counts = (all ?? []).reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.status]: (acc[i.status] ?? 0) + 1 }), {})
  const items = (data ?? []) as QueueItem[]
  // Só mostra "Falhou" e "Rejeitado" quando há algum, para a fila ficar limpa.
  const tabs = QUEUE_TABS.filter((t) => !['failed', 'rejected'].includes(t) || counts[t] || t === status)

  return (
    <section className="flex min-h-0 flex-col border-line bg-pane md:border-r">
      <div className="px-5 pb-3 pt-5">
        <h2 className="font-serif text-[28px] leading-none">Revisão</h2>
      </div>
      <div className="flex flex-wrap gap-1.5 border-b border-line px-5 pb-3.5">
        {tabs.map((t) => (
          <Link key={t} href={`/conteudos?estado=${t}`} className={t === status ? 'chip-on' : 'chip'}>
            {STATUS_LABEL[t]}
            <span className="opacity-60">{counts[t] ?? 0}</span>
          </Link>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto max-md:max-h-80">
        {items.length === 0 ? (
          <p className="p-5 text-muted">Nada aqui.</p>
        ) : (
          items.map((item) => {
            const on = item.id === activeId
            return (
              <Link
                key={item.id}
                href={`/conteudos/${item.id}?estado=${status}`}
                aria-current={on ? 'true' : undefined}
                className={`relative grid grid-cols-[52px_1fr] gap-3 border-b border-line px-5 py-3.5 transition ${
                  on ? 'bg-accent-soft before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-accent' : 'hover:bg-[#faf9f6]'
                }`}
              >
                {item.asset_urls[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.asset_urls[0]} alt="" className="aspect-[4/5] w-[52px] rounded-[5px] object-cover" />
                ) : (
                  <div className="aspect-[4/5] w-[52px] rounded-[5px] bg-line" />
                )}
                <div className="min-w-0">
                  <p className="line-clamp-2 font-semibold leading-snug">{item.hook}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {item.channel ? (
                      <ChannelBadge channel={item.channel} />
                    ) : item.suggested_channel ? (
                      <ChannelBadge channel={item.suggested_channel} prefix="sugere " />
                    ) : null}
                    <span>{item.format === 'carousel' ? `${item.slides.length} slides` : 'Imagem'}</span>
                    <span>· {formatLisbon(item.updated_at, false)}</span>
                  </div>
                </div>
              </Link>
            )
          })
        )}
      </div>
    </section>
  )
}
