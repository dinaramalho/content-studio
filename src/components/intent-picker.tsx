import { INTENT_LABEL, INTENTS } from '@/lib/ai/skills'

const SKILLS = {
  organic: 'social + copywriting',
  paid: 'ad-creative + ads + copywriting',
} as const

/** Escolha da intenção — decide que skills entram na geração. */
export function IntentPicker({ compact = false }: { compact?: boolean }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1.5">
      {compact ? null : <legend className="float-left mr-1 text-xs text-faint">Intenção</legend>}
      {INTENTS.map((i) => (
        <label
          key={i}
          title={`Skills: ${SKILLS[i]}`}
          className="chip cursor-pointer has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white"
        >
          <input type="radio" name="intent" value={i} defaultChecked={i === 'organic'} className="sr-only" />
          {INTENT_LABEL[i]}
        </label>
      ))}
    </fieldset>
  )
}
