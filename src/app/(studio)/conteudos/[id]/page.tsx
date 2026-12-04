import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import {
  approveContent,
  backToDraft,
  cancelSchedule,
  publishNow,
  rejectContent,
  reviseWithAI,
  saveContent,
  scheduleContent,
} from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { SlidesEditor } from '@/components/slides-editor'
import { ChannelBadge, Skeleton, StatusBadge } from '@/components/ui'
import { INTENT_LABEL } from '@/lib/ai/skills'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon, utcToLisbonLocal } from '@/lib/time'
import { buildCaption, CHANNEL_LABEL, CHANNELS, type Brand, type ContentItem, type Publication } from '@/lib/types'

const EDITABLE = ['draft', 'approved', 'rejected', 'failed']

const CHANNEL_HELP = {
  organic: 'Publicar no feed para crescer audiência.',
  paid: 'Só como anúncio (campanhas chegam na Fase 3).',
  both: 'Publicar no feed e promover se performar bem.',
} as const

function defaultScheduleTime(): string {
  const d = new Date(Date.now() + 24 * 3_600_000)
  const local = utcToLisbonLocal(d)
  return `${local.slice(0, 10)}T19:00`
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await supabaseServer()
  const { data } = await supabase.from('content_items').select('*, brand:brands(*)').eq('id', id).maybeSingle()
  if (!data) notFound()
  const item = data as ContentItem & { brand: Brand }
  const { data: pubData } = await supabase
    .from('publications')
    .select('*')
    .eq('content_item_id', id)
    .neq('status', 'cancelled')
    .order('platform')
  const pubs = (pubData ?? []) as Publication[]
  const editable = EDITABLE.includes(item.status)
  const chosen = item.channel ?? item.suggested_channel ?? 'organic'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/conteudos?estado=${item.status}`} className="text-sm text-stone-500 hover:text-ink">← Revisão</Link>
        <StatusBadge status={item.status} />
        {item.channel ? <ChannelBadge channel={item.channel} /> : null}
        <span className="text-xs text-stone-400">
          {item.brand.name} · criado {formatLisbon(item.created_at)}
          {item.model ? ` · ${item.model}` : ''}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
        <span className="badge bg-soft text-stone-700">{INTENT_LABEL[item.intent]}</span>
        {item.skills_used.length ? (
          <>
            <span>Skills usadas:</span>
            {item.skills_used.map((s) => (
              <code key={s} className="rounded bg-soft px-1.5 py-0.5 text-[11px] text-stone-700">{s}</code>
            ))}
          </>
        ) : null}
      </div>

      <h1 className="font-serif text-2xl font-semibold">{item.hook}</h1>

      {/* Pré-visualização */}
      <section>
        <div className="flex snap-x gap-3 overflow-x-auto pb-2">
          {item.asset_urls.map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" className="shrink-0 snap-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Slide ${i + 1}`} className="h-80 w-64 rounded-lg border border-line object-cover" />
            </a>
          ))}
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-stone-600">Ver legenda final</summary>
          <pre className="card mt-2 whitespace-pre-wrap p-4 font-sans text-sm">{buildCaption(item.caption, item.hashtags)}</pre>
        </details>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Edição */}
        <section className="space-y-6">
          <ActionForm action={saveContent} className="card space-y-4 p-5">
            <h2 className="font-semibold">Editar</h2>
            <input type="hidden" name="id" value={item.id} />
            <div>
              <label className="label" htmlFor="hook">Gancho (referência interna)</label>
              <input id="hook" name="hook" defaultValue={item.hook} className="input" disabled={!editable} />
            </div>
            <div>
              <span className="label">Slides</span>
              <SlidesEditor initial={item.slides} disabled={!editable} />
            </div>
            <div>
              <label className="label" htmlFor="caption">Legenda</label>
              <textarea id="caption" name="caption" defaultValue={item.caption} className="input min-h-40" disabled={!editable} />
            </div>
            <div>
              <label className="label" htmlFor="hashtags">Hashtags</label>
              <input id="hashtags" name="hashtags" defaultValue={item.hashtags.map((h) => `#${h}`).join(' ')} className="input" disabled={!editable} />
            </div>
            {editable ? <SubmitButton pendingText="A guardar e renderizar…">Guardar e atualizar slides</SubmitButton> : null}
          </ActionForm>

          {editable ? (
            <ActionForm action={reviseWithAI} className="card space-y-3 p-5">
              <h2 className="font-semibold">Pedir alterações ao Claude</h2>
              <input type="hidden" name="id" value={item.id} />
              <textarea
                name="instructions"
                className="input min-h-24"
                placeholder="Ex.: gancho mais provocador; menos texto por slide; termina com convite para a aula experimental."
              />
              <SubmitButton className="btn-ghost" pendingText="A reescrever (≈30 s)…">Gerar nova versão</SubmitButton>
            </ActionForm>
          ) : null}
        </section>

        {/* Decisão */}
        <aside className="space-y-4">
          {item.rationale ? (
            <div className="rounded-xl border border-gold/30 bg-gold-soft p-4 text-sm">
              <div className="mb-1 flex items-center gap-2 font-semibold">
                Sugestão do Claude
                {item.suggested_channel ? <ChannelBadge channel={item.suggested_channel} /> : null}
              </div>
              <p className="text-stone-700">{item.rationale}</p>
            </div>
          ) : null}

          {item.review_notes ? (
            <div className="card p-4 text-sm">
              <span className="label">Notas da revisão</span>
              <p>{item.review_notes}</p>
            </div>
          ) : null}

          {editable ? (
            <ActionForm action={approveContent} className="card space-y-4 p-5">
              <h2 className="font-semibold">1. Decidir o canal</h2>
              <input type="hidden" name="id" value={item.id} />
              <fieldset className="space-y-2">
                {CHANNELS.map((c) => (
                  <label key={c} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
                    <input type="radio" name="channel" value={c} defaultChecked={c === chosen} className="mt-1" />
                    <span>
                      <span className="block text-sm font-medium">
                        {CHANNEL_LABEL[c]}
                        {c === item.suggested_channel ? <span className="ml-2 text-xs font-normal text-gold">sugerido</span> : null}
                      </span>
                      <span className="block text-xs text-stone-500">{CHANNEL_HELP[c]}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <span className="label">Publicar em</span>
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="platforms" value="instagram" defaultChecked={item.platforms.includes('instagram')} /> Instagram
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="platforms" value="facebook" defaultChecked={item.platforms.includes('facebook')} /> Facebook
                  </label>
                </div>
              </fieldset>
              <SubmitButton className="btn-primary w-full" pendingText="A aprovar…">
                {item.status === 'approved' ? 'Atualizar decisão' : 'Aprovar'}
              </SubmitButton>
            </ActionForm>
          ) : null}

          {item.status === 'approved' && item.channel !== 'paid' ? (
            <div className="card space-y-4 p-5">
              <h2 className="font-semibold">2. Agendar</h2>
              <ActionForm action={scheduleContent} className="space-y-3">
                <input type="hidden" name="id" value={item.id} />
                <div>
                  <label className="label" htmlFor="when">Data e hora (Lisboa)</label>
                  <input id="when" name="when" type="datetime-local" required defaultValue={defaultScheduleTime()} className="input" />
                </div>
                <SubmitButton className="btn-gold w-full" pendingText="A agendar…">Agendar</SubmitButton>
              </ActionForm>
              <ActionForm action={publishNow}>
                <input type="hidden" name="id" value={item.id} />
                <SubmitButton className="btn-ghost w-full" pendingText="A publicar na Meta…">Publicar agora</SubmitButton>
              </ActionForm>
            </div>
          ) : null}

          {item.status === 'approved' && item.channel === 'paid' ? (
            <div className="card p-5 text-sm text-stone-600">
              <h2 className="mb-1 font-semibold text-ink">2. Campanha</h2>
              Aprovado para anúncio. A criação da campanha Meta (em pausa, para ativares) chega na Fase 3. As imagens já estão prontas.
            </div>
          ) : null}

          {pubs.length ? (
            <div className="card divide-y divide-line">
              {pubs.map((p) => (
                <div key={p.id} className="space-y-1 p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium capitalize">{p.platform}</span>
                    <span className="text-xs text-stone-500">{p.status}</span>
                  </div>
                  <div className="text-xs text-stone-500">
                    {p.published_at ? `Publicado ${formatLisbon(p.published_at)}` : `Agendado para ${formatLisbon(p.scheduled_at)}`}
                  </div>
                  {p.permalink ? (
                    <a href={p.permalink} target="_blank" rel="noreferrer" className="text-xs underline">Ver publicação</a>
                  ) : null}
                  {p.last_error ? <p className="text-xs text-red-700">{p.last_error}</p> : null}
                </div>
              ))}
              {item.status === 'scheduled' && pubs.some((p) => p.status === 'scheduled') ? (
                <form action={cancelSchedule} className="p-4">
                  <input type="hidden" name="id" value={item.id} />
                  <button className="btn-danger w-full" type="submit">Cancelar agendamento</button>
                </form>
              ) : null}
            </div>
          ) : null}

          {editable && item.status !== 'rejected' ? (
            <ActionForm action={rejectContent} className="card space-y-3 p-5">
              <h2 className="font-semibold">Rejeitar</h2>
              <input type="hidden" name="id" value={item.id} />
              <textarea name="feedback" className="input min-h-20" placeholder="Porquê? (ex.: tom demasiado vendedor)" />
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <input type="checkbox" name="remember" defaultChecked /> Guardar como aprendizagem para as próximas gerações
              </label>
              <SubmitButton className="btn-danger w-full" pendingText="A rejeitar…">Rejeitar</SubmitButton>
            </ActionForm>
          ) : null}

          {['approved', 'rejected', 'failed'].includes(item.status) ? (
            <form action={backToDraft}>
              <input type="hidden" name="id" value={item.id} />
              <button className="text-xs text-stone-500 hover:text-ink" type="submit">Voltar a pôr em revisão</button>
            </form>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

export default function Page(props: PageProps<'/conteudos/[id]'>) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px]" />}>
      <Detail params={props.params} />
    </Suspense>
  )
}
