import { Suspense } from 'react'
import { addIdea, discardIdea, generateFromIdea } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { QuickGenerateForm } from '@/components/generate-form'
import { IntentPicker } from '@/components/intent-picker'
import { Page, Skeleton } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'

async function Create() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { data: topics } = await supabase
    .from('topics')
    .select('*')
    .eq('brand_id', brand.id)
    .eq('status', 'new')
    .order('created_at', { ascending: false })

  return (
    <>
      <QuickGenerateForm brandId={brand.id} />
      <p className="mt-2.5 text-[12.5px] text-faint">
        O Claude usa o tom de voz, os pilares e as aprendizagens de {brand.name}. Orgânico usa as skills social + copywriting; pago usa ad-creative + ads.
      </p>

      <section className="mt-12">
        <h2 className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">Banco de ideias</h2>
        <div className="grid gap-2">
          {(topics ?? []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-5 text-center text-muted">Sem ideias guardadas. Junta algumas abaixo para gerares quando tiveres tempo.</p>
          ) : (
            (topics ?? []).map((idea) => (
              <div key={idea.id} className="rounded-xl border border-line bg-white px-4 py-3.5">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{idea.title}</p>
                    {idea.notes ? <p className="mt-0.5 whitespace-pre-line text-[13px] text-muted">{idea.notes}</p> : null}
                    <p className="mt-1 text-xs text-faint">
                      {formatLisbon(idea.created_at, false)}
                      {idea.source_url ? (
                        <>
                          {' · '}
                          <a href={idea.source_url} target="_blank" rel="noreferrer" className="underline">fonte</a>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <ActionForm action={generateFromIdea} className="flex flex-wrap items-center gap-1.5">
                    <input type="hidden" name="topic_id" value={idea.id} />
                    <IntentPicker compact />
                    <SubmitButton name="format" value="single_image" className="btn-ghost px-2.5 py-1.5 text-[12.5px]" pendingText="A gerar…">Imagem</SubmitButton>
                    <SubmitButton name="format" value="carousel" className="btn-primary px-2.5 py-1.5 text-[12.5px]" pendingText="A gerar (≈30 s)…">Gerar</SubmitButton>
                  </ActionForm>
                  <form action={discardIdea} className="self-center">
                    <input type="hidden" name="id" value={idea.id} />
                    <button className="text-xs text-faint hover:text-red-700" type="submit" title="Descartar ideia">Descartar</button>
                  </form>
                </div>
              </div>
            ))
          )}
        </div>

        <details className="mt-4">
          <summary className="w-fit cursor-pointer list-none text-[13px] font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">+ Guardar uma ideia para mais tarde</summary>
          <ActionForm action={addIdea} className="card mt-3 grid gap-3 p-5 md:grid-cols-2">
            <input type="hidden" name="brand_id" value={brand.id} />
            <div className="md:col-span-2">
              <label className="label" htmlFor="title">Ideia</label>
              <input id="title" name="title" required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="notes">Notas</label>
              <textarea id="notes" name="notes" className="input min-h-20" />
            </div>
            <div>
              <label className="label" htmlFor="source_url">Link de referência</label>
              <input id="source_url" name="source_url" type="url" className="input" placeholder="https://" />
              <div className="mt-3">
                <SubmitButton pendingText="A guardar…">Guardar ideia</SubmitButton>
              </div>
            </div>
          </ActionForm>
        </details>
      </section>
    </>
  )
}

export default function CreatePage() {
  return (
    <Page narrow>
      <h1 className="pt-6 font-serif text-[54px] leading-none tracking-tight">
        O que vamos <em className="text-accent">publicar</em>?
      </h1>
      <p className="mt-3 text-base text-muted">Escreve a ideia como a dirias a uma colega.</p>
      <Suspense fallback={<Skeleton className="mt-8 h-64" />}>
        <Create />
      </Suspense>
    </Page>
  )
}
