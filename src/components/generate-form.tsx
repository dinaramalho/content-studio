import { generateFromIdea } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { IntentPicker } from '@/components/intent-picker'

/** Gerar diretamente a partir de uma ideia escrita na hora. */
export function QuickGenerateForm({ brandId }: { brandId: string }) {
  return (
    <ActionForm action={generateFromIdea} className="card space-y-3 p-5">
      <input type="hidden" name="brand_id" value={brandId} />
      <div>
        <label className="label" htmlFor="qg-title">Ideia</label>
        <input
          id="qg-title"
          name="title"
          required
          className="input"
          placeholder="Ex.: 3 erros que fazem os adultos desistir do piano no 1.º mês"
        />
      </div>
      <div>
        <label className="label" htmlFor="qg-notes">Notas (opcional)</label>
        <textarea id="qg-notes" name="notes" className="input min-h-20" placeholder="Ângulo, exemplos, o que queres evitar…" />
      </div>
      <IntentPicker />
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="format" value="carousel" pendingText="A gerar (≈30 s)…">Gerar carrossel</SubmitButton>
        <SubmitButton name="format" value="single_image" className="btn-ghost" pendingText="A gerar…">Gerar imagem única</SubmitButton>
      </div>
    </ActionForm>
  )
}
