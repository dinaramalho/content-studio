import { markPublished, saveManualMetrics, unmarkPublished } from '@/app/actions'
import { CopyButton } from '@/components/copy-button'
import { ActionForm, SubmitButton } from '@/components/forms'
import { StepTitle } from '@/components/ui'
import { formatLisbon, utcToLisbonLocal } from '@/lib/time'
import { METRIC_AGES, MANUAL_METRICS, type MetricAge, type Platform, type Publication } from '@/lib/types'

const PLATFORM_LABEL: Record<Platform, string> = { instagram: 'Instagram', facebook: 'Facebook' }
const AGE_LABEL: Record<MetricAge, string> = { '24h': '24 horas', '48h': '48 horas', '7d': '7 dias', '30d': '30 dias' }
const AGE_MS: Record<MetricAge, number> = { '24h': 864e5, '48h': 1728e5, '7d': 6048e5, '30d': 2592e6 }

/** Onde se publica à mão: no Instagram (web ou app) ou no Meta Business Suite, que publica nos dois. */
function openLinks(platform: Platform, fbPageId: string | null) {
  const suite = { href: 'https://business.facebook.com/latest/composer', label: 'Meta Business Suite' }
  return platform === 'instagram'
    ? [{ href: 'https://www.instagram.com/', label: 'Abrir Instagram' }, suite]
    : [{ href: fbPageId ? `https://www.facebook.com/${fbPageId}` : 'https://www.facebook.com/', label: 'Abrir a Página' }, suite]
}

/** Primeiro checkpoint já passado sem métricas registadas (sugestão para o formulário). */
function suggestedAge(publishedAt: string, recorded: Set<string>): MetricAge {
  const age = Date.now() - new Date(publishedAt).getTime()
  const passed = METRIC_AGES.filter((a) => age >= AGE_MS[a])
  return passed.find((a) => !recorded.has(a)) ?? passed.at(-1) ?? '24h'
}

export type Snapshot = { publication_id: string; age: string; metrics: Record<string, number> | null; source: string }

/** Passos para publicar à mão + marcar como publicado + métricas à mão, por plataforma. */
export function ManualPublish({
  itemId,
  images,
  caption,
  fbPageId,
  pubs,
  snapshots,
}: {
  itemId: string
  images: string[]
  caption: string
  fbPageId: string | null
  pubs: Publication[]
  snapshots: Snapshot[]
}) {
  const pending = pubs.filter((p) => p.status !== 'published')
  const now = new Date()
  return (
    <div className="space-y-5">
      {pending.length ? (
        <div className="rounded-xl border-[1.5px] border-ink p-4">
          <StepTitle>Publicar à mão</StepTitle>
          <ol className="space-y-3 text-[13px]">
            <li>
              <b>1. Descarrega os slides</b>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <a href={`/api/conteudos/${itemId}/slides`} className="btn-primary px-3 py-1.5 text-[12.5px]">
                  Todos (.zip)
                </a>
                {images.map((url, i) => (
                  <a key={url} href={`${url}${url.includes('?') ? '&' : '?'}download=slide-${i + 1}.jpg`} className="btn-ghost px-2.5 py-1.5 text-[12px]">
                    {i + 1}
                  </a>
                ))}
              </div>
            </li>
            <li>
              <b>2. Copia a legenda</b> <span className="text-muted">(com hashtags)</span>
              <div className="mt-1.5">
                <CopyButton text={caption} label="Copiar legenda" className="btn-ghost px-3 py-1.5 text-[12.5px]" />
              </div>
            </li>
            <li>
              <b>3. Publica</b> <span className="text-muted">— slides pela ordem, legenda colada.</span>
            </li>
          </ol>

          <div className="mt-4 space-y-3 border-t border-line pt-3">
            {pending.map((p) => (
              <ActionForm key={p.id} action={markPublished} className="space-y-2">
                <input type="hidden" name="publication_id" value={p.id} />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{PLATFORM_LABEL[p.platform]}</span>
                  <span className={`text-xs ${new Date(p.scheduled_at) <= now ? 'font-semibold text-[#b3261e]' : 'text-muted'}`}>
                    {new Date(p.scheduled_at) <= now ? 'Por publicar' : `Lembrete ${formatLisbon(p.scheduled_at)}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {openLinks(p.platform, fbPageId).map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="text-xs text-accent underline">
                      {l.label}
                    </a>
                  ))}
                </div>
                <input name="permalink" type="url" className="input text-[13px]" placeholder="Link do post (opcional)" />
                <div className="flex items-center gap-2">
                  <input
                    name="published_at"
                    type="datetime-local"
                    defaultValue={utcToLisbonLocal(now)}
                    className="rounded-lg border border-line bg-white px-2 py-1.5 text-[12.5px]"
                    aria-label="Publicado em (hora de Lisboa)"
                  />
                  <SubmitButton className="btn-primary flex-1 py-2 text-[13px]" pendingText="A guardar…">
                    Marcar como publicado
                  </SubmitButton>
                </div>
              </ActionForm>
            ))}
          </div>
        </div>
      ) : null}

      {pubs
        .filter((p) => p.status === 'published' && p.published_at)
        .map((p) => {
          const mine = snapshots.filter((s) => s.publication_id === p.id)
          const recorded = new Set(mine.map((s) => s.age))
          return (
            <div key={p.id} className="rounded-xl border border-line p-4">
              <StepTitle>Métricas · {PLATFORM_LABEL[p.platform]}</StepTitle>
              <p className="text-xs text-muted">
                Publicado {formatLisbon(p.published_at!)}
                {p.permalink ? (
                  <>
                    {' · '}
                    <a href={p.permalink} target="_blank" rel="noreferrer" className="text-accent underline">ver post</a>
                  </>
                ) : null}
              </p>

              {mine.length ? (
                <table className="mt-3 w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-muted">
                      <th className="font-medium">Momento</th>
                      {MANUAL_METRICS.map((m) => (
                        <th key={m.key} className="text-right font-medium">{m.label.slice(0, 5)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {METRIC_AGES.filter((a) => recorded.has(a)).map((a) => {
                      const s = mine.find((x) => x.age === a)!
                      return (
                        <tr key={a} className="border-t border-line">
                          <td className="py-1">{a}</td>
                          {MANUAL_METRICS.map((m) => (
                            <td key={m.key} className="text-right tabular-nums">
                              {typeof s.metrics?.[m.key] === 'number' ? s.metrics[m.key].toLocaleString('pt-PT') : '—'}
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : null}

              <ActionForm action={saveManualMetrics} className="mt-3 space-y-2">
                <input type="hidden" name="publication_id" value={p.id} />
                <select name="age" defaultValue={suggestedAge(p.published_at!, recorded)} className="input text-[13px]" aria-label="Momento">
                  {METRIC_AGES.map((a) => (
                    <option key={a} value={a}>
                      Ao fim de {AGE_LABEL[a]}{recorded.has(a) ? ' (substituir)' : ''}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-1.5">
                  {MANUAL_METRICS.map((m) => (
                    <label key={m.key} className="text-[11px] text-muted">
                      {m.label}
                      <input name={m.key} inputMode="numeric" className="input mt-0.5 px-2 py-1.5 text-[13px]" placeholder="—" />
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-faint">Deixa vazio o que não souberes: fica &quot;sem dados&quot;, não 0.</p>
                <SubmitButton className="btn-ghost w-full py-2 text-[13px]" pendingText="A guardar…">Guardar métricas</SubmitButton>
              </ActionForm>

              {p.method === 'manual' ? (
                <form action={unmarkPublished} className="mt-2">
                  <input type="hidden" name="publication_id" value={p.id} />
                  <button className="text-[12px] text-muted hover:text-ink" type="submit">Afinal não publiquei — desfazer</button>
                </form>
              ) : null}
            </div>
          )
        })}
    </div>
  )
}
