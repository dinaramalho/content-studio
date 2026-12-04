import { generateFromIdea } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { IntentPicker } from '@/components/intent-picker'

/** Caixa grande de "Criar": escreve a ideia, escolhe intenção e formato, gera. */
export function QuickGenerateForm({ brandId }: { brandId: string }) {
  return (
    <ActionForm action={generateFromIdea}>
      <input type="hidden" name="brand_id" value={brandId} />
      <div className="mt-8 rounded-[18px] border-[1.5px] border-line bg-white shadow-[0_12px_40px_rgba(25,24,22,.07)] focus-within:border-ink">
        <textarea
          name="title"
          required
          minLength={3}
          aria-label="Ideia"
          className="min-h-24 w-full resize-none bg-transparent px-[22px] pb-2 pt-[22px] text-lg outline-none placeholder:text-faint"
          placeholder="Ex.: 3 erros que fazem os adultos desistir do piano no 1.º mês"
        />
        <details className="px-[22px]">
          <summary className="w-fit cursor-pointer list-none text-xs text-faint hover:text-ink [&::-webkit-details-marker]:hidden">+ notas (ângulo, exemplos, o que evitar)</summary>
          <textarea name="notes" aria-label="Notas" className="input mt-2 min-h-16" />
        </details>
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3 pl-[18px] pt-2.5">
          <IntentPicker />
          <span className="ml-auto flex flex-wrap gap-2">
            <SubmitButton name="format" value="single_image" className="btn-ghost" pendingText="A gerar…">Imagem única</SubmitButton>
            <SubmitButton name="format" value="carousel" className="btn-primary" pendingText="A gerar (≈30 s)…">Gerar carrossel</SubmitButton>
          </span>
        </div>
      </div>
    </ActionForm>
  )
}
