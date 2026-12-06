import Link from 'next/link'
import { Suspense } from 'react'
import { ChannelBadge, Empty, Page, PageHeader, Skeleton } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { isBoostCandidate, median, weightedEngagement, type PostMetrics } from '@/lib/stats'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'
import type { Channel } from '@/lib/types'

type Row = {
  id: string
  platform: string
  published_at: string
  permalink: string | null
  content_item: { id: string; hook: string; channel: Channel | null; asset_urls: string[]; format: string }
  /** Histórico anterior à 0004 (tabela metrics, só leitura). */
  metrics: ({ collected_at: string } & PostMetrics)[]
  /** Snapshots por checkpoint; metrics = null quer dizer "sem dados". */
  metric_snapshots: { captured_at: string; metrics: Record<string, number> | null }[]
}

type Latest = { collected_at: string } & PostMetrics

/** Converte um snapshot (nomes da Meta) para as métricas da tabela; métrica ausente fica null, nunca 0. */
function fromSnapshot(s: Row['metric_snapshots'][number]): Latest | null {
  if (!s.metrics) return null
  const m = s.metrics
  const pick = (k: string) => (typeof m[k] === 'number' ? m[k] : null)
  return { collected_at: s.captured_at, reach: pick('reach'), likes: pick('likes'), comments: pick('comments'), saves: pick('saved'), shares: pick('shares') }
}

const n = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-PT'))
const dec = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))

function Kpi({ label, value, dark = false }: { label: string; value: string; dark?: boolean }) {
  return (
    <div className={`rounded-2xl border p-[18px] ${dark ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}>
      <div className={`text-[12.5px] ${dark ? 'text-faint' : 'text-muted'}`}>{label}</div>
      <div className="mt-2 font-serif text-[38px] leading-none">{value}</div>
    </div>
  )
}

async function Results() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { data } = await supabase
    .from('publications')
    .select(
      'id, platform, published_at, permalink, content_item:content_items!inner(id, hook, channel, asset_urls, format, brand_id), metrics(collected_at, reach, likes, comments, saves, shares), metric_snapshots(captured_at, metrics)',
    )
    .eq('content_item.brand_id', brand.id)
    .eq('status', 'published')
    .eq('platform', 'instagram')
    .order('published_at', { ascending: false })
    .limit(60)

  const rows = ((data ?? []) as unknown as Row[]).map((r) => {
    const all: Latest[] = [...r.metrics, ...r.metric_snapshots.map(fromSnapshot).filter((x): x is Latest => x !== null)]
    const latest: Latest | undefined = all.sort((a, b) => b.collected_at.localeCompare(a.collected_at))[0]
    return { ...r, latest, score: latest ? weightedEngagement(latest) : null }
  })
  if (rows.length === 0) return <Empty>Ainda não há publicações no Instagram. Depois de publicares, marca o conteúdo como publicado e regista as métricas à mão (24h, 48h, 7 dias).</Empty>

  const withData = rows.filter((r) => r.latest)
  const medReach = median(withData.map((r) => r.latest!.reach ?? NaN))
  const medScore = median(withData.map((r) => r.score ?? NaN))
  const boost = (score: number | null) => isBoostCandidate(score, medScore, withData.length)
  const boosts = rows.filter((r) => boost(r.score)).length

  // Gráfico: os 12 posts mais recentes com métricas, do melhor para o pior.
  const chart = withData.filter((r) => r.score !== null).slice(0, 12).sort((a, b) => b.score! - a.score!)
  const threshold = medScore === null ? null : medScore * 1.25
  const max = Math.max(...chart.map((r) => r.score!), threshold ?? 0) * 1.08 || 1
  const pct = (v: number) => `${(v / max) * 100}%`

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Posts com métricas" value={String(withData.length)} />
        <Kpi label="Alcance mediano" value={n(medReach === null ? null : Math.round(medReach))} />
        <Kpi label="Envolvimento mediano" value={dec(medScore)} />
        <Kpi label="Candidatos a boost" value={String(boosts)} dark />
      </div>

      {chart.length ? (
        <div className="card mt-4 px-6 py-[22px]">
          <h2 className="font-semibold">Envolvimento por 100 pessoas alcançadas</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Guardados e partilhas ×2, comentários ×1, gostos ×0,5 · últimos {chart.length} posts</p>
          <div className="mt-7 grid grid-cols-[minmax(0,240px)_1fr_48px] items-center gap-x-3.5 gap-y-2 max-sm:grid-cols-[110px_1fr_40px]">
            {chart.map((r, i) => (
              <div key={r.id} className="contents">
                <Link href={`/conteudos/${r.content_item.id}`} className="flex min-w-0 items-center gap-2.5 hover:underline">
                  {r.content_item.asset_urls[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.content_item.asset_urls[0]} alt="" className="aspect-[4/5] w-[30px] shrink-0 rounded-[3px] object-cover" />
                  ) : null}
                  <span className="truncate text-[13px]">{r.content_item.hook}</span>
                </Link>
                <div className="relative h-[22px] rounded-md bg-paper">
                  <div className={`h-full rounded-md ${boost(r.score) ? 'bg-accent' : 'bg-[#c9c5bc]'}`} style={{ width: pct(r.score!) }} />
                  {medScore !== null ? (
                    <div className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-ink" style={{ left: pct(medScore) }}>
                      {i === 0 ? <span className="absolute -top-5 -left-4 whitespace-nowrap text-[10.5px] text-muted">mediana</span> : null}
                    </div>
                  ) : null}
                  {threshold !== null && withData.length >= 5 ? (
                    <div className="absolute -inset-y-1 border-l-[1.5px] border-dashed border-accent" style={{ left: pct(threshold) }}>
                      {i === 0 ? <span className="absolute -top-5 -left-3 whitespace-nowrap text-[10.5px] text-accent">boost</span> : null}
                    </div>
                  ) : null}
                </div>
                <div className="text-right text-[13px] font-semibold tabular-nums">{dec(r.score)}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-accent" />≥ 1,25× a mediana: candidato a boost</span>
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-[#c9c5bc]" />restantes</span>
            {withData.length < 5 ? <span>O boost só é calculado a partir de 5 posts com métricas.</span> : null}
          </div>
        </div>
      ) : null}

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="border-b border-line text-left text-[11px] uppercase tracking-[0.08em] text-muted">
            <tr>
              <th className="p-3 pl-5 font-semibold">Post</th>
              <th className="p-3 font-semibold">Canal</th>
              <th className="p-3 text-right font-semibold">Alcance</th>
              <th className="p-3 text-right font-semibold">Guardados</th>
              <th className="p-3 text-right font-semibold">Partilhas</th>
              <th className="p-3 text-right font-semibold">Coment.</th>
              <th className="p-3 text-right font-semibold">Gostos</th>
              <th className="p-3 pr-5 text-right font-semibold">Envolv.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className={boost(r.score) ? 'bg-accent-soft/60' : ''}>
                <td className="p-3 pl-5">
                  <Link href={`/conteudos/${r.content_item.id}`} className="block min-w-48">
                    <span className="line-clamp-1 font-medium">{r.content_item.hook}</span>
                    <span className="text-xs text-faint">
                      {formatLisbon(r.published_at, false)}
                      {boost(r.score) ? <span className="text-accent"> · candidato a boost</span> : null}
                    </span>
                  </Link>
                </td>
                <td className="p-3">{r.content_item.channel ? <ChannelBadge channel={r.content_item.channel} /> : null}</td>
                <td className="p-3 text-right tabular-nums">{n(r.latest?.reach)}</td>
                <td className="p-3 text-right tabular-nums">{n(r.latest?.saves)}</td>
                <td className="p-3 text-right tabular-nums">{n(r.latest?.shares)}</td>
                <td className="p-3 text-right tabular-nums">{n(r.latest?.comments)}</td>
                <td className="p-3 text-right tabular-nums">{n(r.latest?.likes)}</td>
                <td className="p-3 pr-5 text-right font-semibold tabular-nums">{dec(r.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export default function ResultsPage() {
  return (
    <Page>
      <PageHeader title="Resultados" eyebrow="Instagram · o que está a funcionar e o que merece ir a pago" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Results />
      </Suspense>
    </Page>
  )
}
