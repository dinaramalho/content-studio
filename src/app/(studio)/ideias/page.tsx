import { Suspense } from 'react'
import { addIdea, discardIdea, generateFromIdea } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { IntentPicker } from '@/components/intent-picker'
import { Empty, PageHeader, Skeleton } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { supabaseServer } from '@/lib/supabase/server'
import { formatLisbon } from '@/lib/time'

async function Ideas() {
  const { brand } = await getActiveBrand()
  const supabase = await supabaseServer()
  const { data: ideas } = await supabase
    .from('ideas')
    .select('*')
    .eq('brand_id', brand.id)
    .eq('status', 'new')
    .order('created_at', { ascending: false })

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-3">
        {(ideas ?? []).length === 0 ? (
          <Empty>Sem ideias por usar. Junta algumas ao lado.</Empty>
        ) : (
          (ideas ?? []).map((idea) => (
            <div key={idea.id} className="card p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{idea.title}</p>
                  {idea.notes ? <p className="mt-1 whitespace-pre-line text-sm text-stone-600">{idea.notes}</p> : null}
                  <p className="mt-2 text-xs text-stone-400">
                    {formatLisbon(idea.created_at, false)}
                    {idea.source_url ? (
                      <>
                        {' · '}
                        <a href={idea.source_url} target="_blank" rel="noreferrer" className="underline">fonte</a>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ActionForm action={generateFromIdea} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="idea_id" value={idea.id} />
                  <IntentPicker compact />
                  <SubmitButton name="format" value="carousel" pendingText="A gerar (≈30 s)…">Gerar carrossel</SubmitButton>
                  <SubmitButton name="format" value="single_image" className="btn-ghost" pendingText="A gerar…">Imagem única</SubmitButton>
                </ActionForm>
                <form action={discardIdea} className="ml-auto">
                  <input type="hidden" name="id" value={idea.id} />
                  <button className="text-xs text-stone-500 hover:text-red-700" type="submit">Descartar</button>
                </form>
              </div>
            </div>
          ))
        )}
      </section>

      <aside>
        <ActionForm action={addIdea} className="card sticky top-4 space-y-3 p-5">
          <h2 className="font-semibold">Nova ideia</h2>
          <input type="hidden" name="brand_id" value={brand.id} />
          <div>
            <label className="label" htmlFor="title">Ideia</label>
            <input id="title" name="title" required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="notes">Notas</label>
            <textarea id="notes" name="notes" className="input min-h-24" />
          </div>
          <div>
            <label className="label" htmlFor="source_url">Link de referência</label>
            <input id="source_url" name="source_url" type="url" className="input" placeholder="https://" />
          </div>
          <SubmitButton pendingText="A guardar…">Guardar ideia</SubmitButton>
        </ActionForm>
      </aside>
    </div>
  )
}

export default function Page() {
  return (
    <>
      <PageHeader title="Ideias" subtitle="O banco de temas. Gera um conteúdo a partir de qualquer ideia." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Ideas />
      </Suspense>
    </>
  )
}
