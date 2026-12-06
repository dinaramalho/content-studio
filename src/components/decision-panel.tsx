'use client'

import { useState } from 'react'
import { decideContent } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'
import { StepTitle } from '@/components/ui'
import type { Slot } from '@/lib/time'
import { CHANNEL_LABEL, CHANNELS, PLATFORMS, type Channel, type Platform } from '@/lib/types'

const CHANNEL_SHORT: Record<Channel, string> = { organic: 'feed', paid: 'anúncio', both: 'feed + boost' }
const CHANNEL_HELP: Record<Channel, string> = {
  organic: 'Publicar no feed para crescer audiência.',
  paid: 'Só como anúncio. A criação de campanhas chega na Fase 3.',
  both: 'Publicar no feed e promover se performar bem.',
}
const PLATFORM_LABEL: Record<Platform, string> = { instagram: 'Instagram', facebook: 'Facebook' }

/** Passos 1–3 da revisão: canal, onde e quando. Um botão aprova e agenda. */
export function DecisionPanel({
  id,
  approved,
  initialChannel,
  suggested,
  platforms,
  manual,
  slots,
  customDefault,
}: {
  id: string
  approved: boolean
  initialChannel: Channel
  suggested: Channel | null
  platforms: Platform[]
  /** Publicação manual: agendar é um lembrete e "publicar já" abre os passos para publicar à mão. */
  manual: boolean
  slots: Slot[]
  customDefault: string
}) {
  const [channel, setChannel] = useState<Channel>(initialChannel)
  const [when, setWhen] = useState<string>(slots[0]?.value ?? 'custom')
  const chosen = when === 'custom' ? null : slots.find((s) => s.value === when)

  return (
    <ActionForm action={decideContent} className="space-y-[22px]">
      <input type="hidden" name="id" value={id} />

      <div>
        <StepTitle n={1}>Canal</StepTitle>
        <div className="grid grid-cols-3 gap-1.5">
          {CHANNELS.map((c) => (
            <label key={c} className="choice relative px-2 py-3 text-center">
              <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="sr-only" />
              {c === suggested ? (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-claude px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wider text-white">
                  sugerido
                </span>
              ) : null}
              <b className="block text-[13.5px] font-semibold">{c === 'both' ? 'Ambos' : CHANNEL_LABEL[c]}</b>
              <small className="text-[11px] text-muted">{CHANNEL_SHORT[c]}</small>
            </label>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">{CHANNEL_HELP[channel]}</p>
      </div>

      <div>
        <StepTitle n={2}>Onde</StepTitle>
        <div className="grid grid-cols-2 gap-1.5">
          {PLATFORMS.map((p) => (
            <label key={p} className="choice flex items-center gap-2 px-3 py-2.5 font-medium has-[:checked]:border-ink has-[:checked]:bg-white">
              <input type="checkbox" name="platforms" value={p} defaultChecked={platforms.includes(p)} className="size-4 accent-ink" />
              {PLATFORM_LABEL[p]}
            </label>
          ))}
        </div>
      </div>

      {channel === 'paid' ? (
        <>
          <div>
            <StepTitle n={3}>Campanha</StepTitle>
            <p className="text-[12.5px] text-muted">
              A criação da campanha Meta (em pausa, para ativares) chega na Fase 3. Por agora fica aprovado, com as imagens prontas.
            </p>
          </div>
          <SubmitButton name="decision" value="approve" className="btn-primary w-full py-3.5 text-[14.5px]" pendingText="A aprovar…">
            {approved ? 'Atualizar decisão' : 'Aprovar para anúncio'}
          </SubmitButton>
        </>
      ) : (
        <>
          <div>
            <StepTitle n={3}>Quando</StepTitle>
            {manual ? (
              <p className="-mt-1 mb-2 text-[12px] text-muted">Publicas tu: na hora escolhida aparece um aviso no estúdio.</p>
            ) : null}
            <div className="grid grid-cols-3 gap-1.5">
              {slots.map((s) => (
                <label key={s.value} className="choice px-2.5 py-2">
                  <input type="radio" name="when" value={s.value} checked={when === s.value} onChange={() => setWhen(s.value)} className="sr-only" />
                  <b className="block text-[13px]">{s.day} {s.time}</b>
                  <small className="text-[11px] text-muted">Lisboa</small>
                </label>
              ))}
            </div>
            <label className="choice mt-1.5 flex items-center gap-2 px-2.5 py-2">
              <input type="radio" name="when" value="custom" checked={when === 'custom'} onChange={() => setWhen('custom')} className="sr-only" />
              <span className="text-[13px] font-semibold">Outra hora</span>
              <input
                type="datetime-local"
                name="when_custom"
                defaultValue={customDefault}
                onFocus={() => setWhen('custom')}
                className="ml-auto rounded-lg border border-line bg-white px-2 py-1 text-[12.5px] outline-none focus:border-ink"
              />
            </label>
          </div>

          <div>
            <SubmitButton name="decision" value="schedule" className="btn-primary w-full py-3.5 text-[14.5px]" pendingText="A agendar…">
              {manual ? 'Aprovar e lembrar' : 'Aprovar e agendar'}{chosen ? ` · ${chosen.day.toLowerCase()} ${chosen.time}` : ''}
            </SubmitButton>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <SubmitButton name="decision" value="publish" className="btn-ghost text-[13px] text-muted" pendingText={manual ? 'A preparar…' : 'A publicar…'}>
                {manual ? 'Publicar já (à mão)' : 'Publicar já'}
              </SubmitButton>
              <SubmitButton name="decision" value="approve" className="btn-ghost text-[13px] text-muted" pendingText="A aprovar…">
                {approved ? 'Atualizar decisão' : 'Só aprovar'}
              </SubmitButton>
            </div>
          </div>
        </>
      )}
    </ActionForm>
  )
}
