'use client'

import { useState } from 'react'
import type { Slide } from '@/lib/types'

const KIND_LABEL: Record<Slide['kind'], string> = { cover: 'Capa', content: 'Conteúdo', cta: 'CTA' }

/** Edita a lista de slides e serializa-a num input escondido "slides". */
export function SlidesEditor({ initial, disabled }: { initial: Slide[]; disabled?: boolean }) {
  const [slides, setSlides] = useState<Slide[]>(initial)

  const update = (i: number, patch: Partial<Slide>) =>
    setSlides((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))
  const move = (i: number, dir: -1 | 1) =>
    setSlides((prev) => {
      const j = i + dir
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const remove = (i: number) => setSlides((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev))
  const add = () =>
    setSlides((prev) => {
      if (prev.length >= 10) return prev
      const next = [...prev]
      const insertAt = prev.at(-1)?.kind === 'cta' ? prev.length - 1 : prev.length
      next.splice(insertAt, 0, { kind: 'content', heading: 'Novo slide', body: '' })
      return next
    })

  return (
    <div className="space-y-3">
      <input type="hidden" name="slides" value={JSON.stringify(slides)} />
      {slides.map((s, i) => (
        <div key={i} className="rounded-lg border border-line bg-soft/50 p-3">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-xs font-semibold text-stone-500">{i + 1}</span>
            <select
              className="rounded-md border border-line bg-white px-2 py-1 text-xs"
              value={s.kind}
              disabled={disabled}
              onChange={(e) => update(i, { kind: e.target.value as Slide['kind'] })}
            >
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <div className="ml-auto flex gap-1">
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label="Subir">
                ↑
              </button>
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => move(i, 1)} disabled={disabled || i === slides.length - 1} aria-label="Descer">
                ↓
              </button>
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => remove(i)} disabled={disabled || slides.length === 1} aria-label="Remover">
                ✕
              </button>
            </div>
          </div>
          <input
            className="input mb-2 font-semibold"
            value={s.heading}
            maxLength={140}
            disabled={disabled}
            onChange={(e) => update(i, { heading: e.target.value })}
            placeholder="Título"
          />
          <textarea
            className="input min-h-16"
            value={s.body}
            maxLength={400}
            disabled={disabled}
            onChange={(e) => update(i, { body: e.target.value })}
            placeholder="Texto (opcional)"
          />
          <p className="mt-1 text-right text-[11px] text-stone-400">
            {s.heading.length}/120 · {s.body.length}/320
          </p>
        </div>
      ))}
      <button type="button" className="btn-ghost w-full" onClick={add} disabled={disabled || slides.length >= 10}>
        + Adicionar slide
      </button>
    </div>
  )
}
