import Link from 'next/link'
import { Suspense } from 'react'
import { ChannelBadge, Empty, PageHeader, Skeleton } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { isBoostCandidate, median, weightedEngagement } from '@/lib/stats'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'
import type { Channel } from '@/lib/types'

type Row = {
  id: string
  platform: string
  published_at: string
  permalink: string | null
  content_item: { id: string; hook: string; channel: Channel | null; asset_urls: string[]; format: string }
  metrics: { collected_at: string; reach: number | null; likes: number | null; comments: number | null; saves: number | null; shares: number | null }[]
}

const n = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-PT'))

async function Results() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { data } = await supabase
    .from('publications')
    .select(
      'id, platform, published_at, permalink, content_item:content_items!inner(id, hook, channel, asset_urls, format, brand_id), metrics(collected_at, reach, likes, comments, saves, shares)',
    )
    .eq('content_item.brand_id', brand.id)
    .eq('status', 'published')
    .eq('platform', 'instagram')
    .order('published_at', { ascending: false })
    .limit(60)

  const rows = ((data ?? []) as unknown as Row[]).map((r) => {
    const latest = [...r.metrics].sort((a, b) => b.collected_at.localeCompare(a.collected_at))[0]
    return { ...r, latest, score: latest ? weightedEngagement(latest) : null }
  })
  if (rows.length === 0) return <Empty>Ainda não há publicações no Instagram com métricas (são recolhidas ~24 h depois de publicar).</Empty>

  const withData = rows.filter((r) => r.latest)
  const medReach = median(withData.map((r) => r.latest!.reach ?? NaN))
  const medScore = median(withData.map((r) => r.score ?? NaN))

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4">
          <div className="text-2xl font-semibold">{withData.length}</div>
          <div className="text-sm text-stone-500">Posts com métricas</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold">{n(medReach === null ? null : Math.round(medReach))}</div>
          <div className="text-sm text-stone-500">Alcance mediano</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold">{medScore === null ? '—' : medScore.toFixed(1)}</div>
          <div className="text-sm text-stone-500">Envolvimento mediano*</div>
        </div>
        <div className="card p-4">
          <div className="text-2xl font-semibold">
            {rows.filter((r) => isBoostCandidate(r.score, medScore, withData.length)).length}
          </div>
          <div className="text-sm text-stone-500">Candidatos a boost</div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="p-3">Post</th>
              <th className="p-3">Canal</th>
              <th className="p-3 text-right">Alcance</th>
              <th className="p-3 text-right">Guardados</th>
              <th className="p-3 text-right">Partilhas</th>
              <th className="p-3 text-right">Coment.</th>
              <th className="p-3 text-right">Gostos</th>
              <th className="p-3 text-right">Envolv.*</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const boost = isBoostCandidate(r.score, medScore, withData.length)
              return (
                <tr key={r.id} className={boost ? 'bg-gold-soft/60' : ''}>
                  <td className="p-3">
                    <Link href={`/conteudos/${r.content_item.id}`} className="flex items-center gap-3">
                      {r.content_item.asset_urls[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.content_item.asset_urls[0]} alt="" className="h-12 w-10 rounded object-cover" />
                      ) : null}
                      <span className="min-w-0">
                        <span className="line-clamp-1 font-medium">{r.content_item.hook}</span>
                        <span className="text-xs text-stone-400">
                          {formatLisbon(r.published_at, false)}
                          {boost ? ' · ⭐ candidato a boost' : ''}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="p-3">{r.content_item.channel ? <ChannelBadge channel={r.content_item.channel} /> : null}</td>
                  <td className="p-3 text-right tabular-nums">{n(r.latest?.reach)}</td>
                  <td className="p-3 text-right tabular-nums">{n(r.latest?.saves)}</td>
                  <td className="p-3 text-right tabular-nums">{n(r.latest?.shares)}</td>
                  <td className="p-3 text-right tabular-nums">{n(r.latest?.comments)}</td>
                  <td className="p-3 text-right tabular-nums">{n(r.latest?.likes)}</td>
                  <td className="p-3 text-right tabular-nums">{r.score === null ? '—' : r.score.toFixed(1)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-stone-500">
        * Envolvimento ponderado por cada 100 pessoas alcançadas: guardados e partilhas ×2, comentários ×1, gostos ×0,5. Candidato a
        boost = ≥ 1,25× a mediana da marca (a partir de 5 posts com métricas).
      </p>
    </>
  )
}

export default function Page() {
  return (
    <>
      <PageHeader title="Resultados" subtitle="Instagram — o que está a funcionar e o que merece ir a pago." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Results />
      </Suspense>
    </>
  )
}
