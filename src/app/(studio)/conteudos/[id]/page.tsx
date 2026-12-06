import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { backToDraft, cancelSchedule, rejectContent, reviseWithAI, saveContent } from '@/app/actions'
import { DecisionPanel } from '@/components/decision-panel'
import { ManualPublish, type Snapshot } from '@/components/manual-publish'
import { ActionForm, SubmitButton } from '@/components/forms'
import { PhonePreview } from '@/components/phone-preview'
import { parseStatus, ReviewQueue } from '@/components/review-queue'
import { SlidesEditor } from '@/components/slides-editor'
import { ChannelBadge, ClaudeNote, Skeleton, StatusBadge, StepTitle } from '@/components/ui'
import { INTENT_LABEL } from '@/lib/ai/skills'
import { env } from '@/lib/env'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon, suggestSlots, utcToLisbonLocal } from '@/lib/time'
import { buildCaption, CHANNEL_LABEL, type Brand, type ContentItem, type Publication } from '@/lib/types'

const EDITABLE = ['draft', 'in_review', 'approved', 'rejected', 'failed']

const PUB_STATUS: Record<Publication['status'], string> = {
  scheduled: 'Agendado',
  publishing: 'A publicar',
  published: 'Publicado',
  failed: 'Falhou',
  cancelled: 'Cancelado',
}

async function Review({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ estado?: string }> }) {
  const [{ id }, { estado }] = await Promise.all([params, searchParams])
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
  const manualPubs = pubs.filter((p) => p.method === 'manual')
  const apiPubs = pubs.filter((p) => p.method !== 'manual')
  const { data: snapData } = pubs.length
    ? await supabase.from('metric_snapshots').select('publication_id, age, metrics, source').in('publication_id', pubs.map((p) => p.id))
    : { data: [] }
  const manualMode = env().PUBLISH_MODE === 'manual'
  const editable = EDITABLE.includes(item.status)
  const now = new Date()
  const handle = item.brand.handle || item.brand.name.toLowerCase().replace(/\s+/g, '')

  return (
    <div className="grid lg:h-screen lg:grid-cols-[320px_1fr_360px] xl:grid-cols-[340px_1fr_380px]">
      <ReviewQueue brandId={item.brand_id} status={parseStatus(estado, item.status)} activeId={item.id} />

      {/* Pré-visualização */}
      <section className="flex flex-col items-center px-6 pb-10 pt-7 lg:overflow-y-auto">
        <div className="mb-4 flex w-full max-w-[560px] flex-wrap items-center gap-2 text-[12.5px] text-muted">
          <StatusBadge status={item.status} />
          {item.channel ? <ChannelBadge channel={item.channel} /> : null}
          <span className="badge bg-paper text-ink">{INTENT_LABEL[item.intent]}</span>
          {item.skills_used.length ? <span>{item.skills_used.join(' · ')}</span> : null}
          <span className="ml-auto">criado {formatLisbon(item.created_at)}</span>
        </div>
        <h1 className="mb-6 w-full max-w-[560px] font-serif text-[30px] leading-tight">{item.hook}</h1>

        <PhonePreview
          key={item.id + item.rendered_at}
          images={item.asset_urls}
          caption={item.caption}
          hashtags={item.hashtags}
          handle={handle}
          brandName={item.brand.name}
        />

        {/* Edição: fechada por omissão, para a pré-visualização ser o foco */}
        <details className="group mt-8 w-full max-w-[560px]">
          <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
            <span className="chip group-open:chip-on">{editable ? 'Editar slides, legenda e hashtags' : 'Ver slides, legenda e hashtags'}</span>
          </summary>
          <ActionForm action={saveContent} className="card mt-4 space-y-4 p-5">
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
        </details>
      </section>

      {/* Decisão */}
      <aside className="flex flex-col gap-[22px] border-line bg-pane p-[22px] lg:overflow-y-auto lg:border-l">
        {item.rationale && item.suggested_channel ? (
          <ClaudeNote title={`Claude sugere ${CHANNEL_LABEL[item.suggested_channel].toLowerCase()}`}>{item.rationale}</ClaudeNote>
        ) : null}

        {item.review_notes ? (
          <div className="rounded-xl border border-line p-3.5 text-[13px]">
            <span className="label">Notas da revisão</span>
            {item.review_notes}
          </div>
        ) : null}

        {editable ? (
          <DecisionPanel
            key={item.id + item.status}
            id={item.id}
            approved={item.status === 'approved'}
            initialChannel={item.channel ?? item.suggested_channel ?? 'organic'}
            suggested={item.suggested_channel}
            platforms={item.platforms.length ? item.platforms : ['instagram', 'facebook']}
            manual={manualMode}
            slots={suggestSlots(now)}
            customDefault={`${utcToLisbonLocal(new Date(now.getTime() + 86_400_000)).slice(0, 10)}T19:00`}
          />
        ) : null}

        {manualPubs.length ? (
          <ManualPublish
            itemId={item.id}
            images={item.asset_urls}
            caption={buildCaption(item.caption, item.hashtags)}
            fbPageId={item.brand.fb_page_id}
            pubs={manualPubs}
            snapshots={(snapData ?? []) as Snapshot[]}
          />
        ) : null}

        {item.status === 'scheduled' && manualPubs.some((p) => p.status === 'scheduled') && !apiPubs.length ? (
          <form action={cancelSchedule}>
            <input type="hidden" name="id" value={item.id} />
            <button className="text-[13px] text-muted hover:text-red-700" type="submit">Cancelar (volta a aprovado)</button>
          </form>
        ) : null}

        {apiPubs.length ? (
          <div>
            <StepTitle>Publicações</StepTitle>
            <div className="divide-y divide-line rounded-xl border border-line">
              {apiPubs.map((p) => (
                <div key={p.id} className="space-y-1 p-3.5 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold capitalize">{p.platform}</span>
                    <span className="text-xs text-muted">{PUB_STATUS[p.status]}</span>
                  </div>
                  <div className="text-xs text-muted">
                    {p.published_at ? `Publicado ${formatLisbon(p.published_at)}` : `Agendado para ${formatLisbon(p.scheduled_at)}`}
                  </div>
                  {p.permalink ? (
                    <a href={p.permalink} target="_blank" rel="noreferrer" className="text-xs text-accent underline">Ver publicação</a>
                  ) : null}
                  {p.last_error ? <p className="text-xs text-red-700">{p.last_error}</p> : null}
                </div>
              ))}
            </div>
            {item.status === 'scheduled' && apiPubs.some((p) => p.status === 'scheduled') ? (
              <form action={cancelSchedule} className="mt-2">
                <input type="hidden" name="id" value={item.id} />
                <button className="btn-danger w-full" type="submit">Cancelar agendamento</button>
              </form>
            ) : null}
          </div>
        ) : null}

        {editable ? (
          <ActionForm action={reviseWithAI}>
            <StepTitle>Pedir alterações</StepTitle>
            <input type="hidden" name="id" value={item.id} />
            <div className="flex flex-col rounded-xl border-[1.5px] border-line focus-within:border-ink">
              <textarea
                name="instructions"
                className="min-h-16 resize-none bg-transparent p-3 text-[13.5px] outline-none"
                placeholder="Ex.: gancho mais provocador; menos texto por slide; termina com convite para a aula experimental."
              />
              <div className="flex items-center justify-between border-t border-line py-1.5 pl-3 pr-1.5">
                <span className="text-[11.5px] text-faint">O Claude reescreve em ≈30 s</span>
                <SubmitButton className="btn-accent px-3 py-1.5 text-[12.5px]" pendingText="A reescrever…">Enviar</SubmitButton>
              </div>
            </div>
          </ActionForm>
        ) : null}

        {editable && item.status !== 'rejected' ? (
          <details className="group">
            <summary className="cursor-pointer list-none text-[13px] text-muted hover:text-red-700 [&::-webkit-details-marker]:hidden">
              Rejeitar este conteúdo…
            </summary>
            <ActionForm action={rejectContent} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={item.id} />
              <textarea name="feedback" className="input min-h-20" placeholder="Porquê? (ex.: tom demasiado vendedor)" />
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" name="remember" defaultChecked className="accent-ink" /> Guardar como aprendizagem para as próximas gerações
              </label>
              <SubmitButton className="btn-danger w-full" pendingText="A rejeitar…">Rejeitar</SubmitButton>
            </ActionForm>
          </details>
        ) : null}

        {['approved', 'rejected', 'failed'].includes(item.status) ? (
          <form action={backToDraft}>
            <input type="hidden" name="id" value={item.id} />
            <button className="text-[13px] text-muted hover:text-ink" type="submit">Voltar a pôr em revisão</button>
          </form>
        ) : null}
      </aside>
    </div>
  )
}

export default function Page(props: PageProps<'/conteudos/[id]'>) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 p-5 lg:h-screen lg:grid-cols-[320px_1fr_360px]">
          <Skeleton className="h-full min-h-60" />
          <Skeleton className="h-full min-h-96" />
          <Skeleton className="h-full min-h-60" />
        </div>
      }
    >
      <Review params={props.params} searchParams={props.searchParams as Promise<{ estado?: string }>} />
    </Suspense>
  )
}
