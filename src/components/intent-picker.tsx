import { INTENT_LABEL, INTENTS } from '@/lib/ai/skills'

const HELP = {
  organic: 'Valor para guardar e partilhar · skills social + copywriting',
  paid: 'Criativo de anúncio centrado na oferta · skills ad-creative + ads',
} as const

/** Escolha da intenção — decide que skills entram na geração. */
export function IntentPicker({ compact = false }: { compact?: boolean }) {
  return (
    <fieldset className={compact ? 'flex flex-wrap gap-2' : 'grid gap-2 sm:grid-cols-2'}>
      {INTENTS.map((i) => (
        <label
          key={i}
          className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-white p-2.5 text-sm has-[:checked]:border-ink has-[:checked]:bg-soft"
        >
          <input type="radio" name="intent" value={i} defaultChecked={i === 'organic'} className="mt-0.5" />
          <span>
            <span className="block font-medium">{INTENT_LABEL[i]}</span>
            {compact ? null : <span className="block text-xs text-stone-500">{HELP[i]}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
