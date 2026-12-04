'use client'

import { useState } from 'react'
import { BookmarkIcon, CommentIcon, HeartIcon, SendIcon } from '@/components/icons'

/** Pré-visualização do post num telemóvel, como vai aparecer no Instagram ou no Facebook. */
export function PhonePreview({
  images,
  caption,
  hashtags,
  handle,
  brandName,
}: {
  images: string[]
  caption: string
  hashtags: string[]
  handle: string
  brandName: string
}) {
  const [net, setNet] = useState<'ig' | 'fb'>('ig')
  const [i, setI] = useState(0)
  const n = images.length
  const idx = Math.min(i, Math.max(n - 1, 0))
  const tags = hashtags.length ? hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ') : ''

  const avatar = <span className="size-[30px] shrink-0 rounded-full border-2 border-[#C9A227] bg-[#14110F]" />
  const empty = <div className="grid aspect-[4/5] w-full place-items-center bg-paper text-xs text-muted">Sem slides renderizados</div>

  return (
    <div className="flex w-full flex-col items-center">
      <div className="mb-5 inline-flex rounded-[10px] bg-[#e9e7e1] p-[3px]" role="tablist" aria-label="Pré-visualização">
        {(['ig', 'fb'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={net === k}
            onClick={() => setNet(k)}
            className={`rounded-lg px-3 py-1.5 text-[13px] ${net === k ? 'bg-white font-semibold text-ink shadow-sm' : 'text-muted'}`}
          >
            {k === 'ig' ? 'Instagram' : 'Facebook'}
          </button>
        ))}
      </div>

      <div className="w-[360px] max-w-full rounded-[44px] bg-white p-3.5 shadow-[0_0_0_9px_#191816,0_30px_70px_rgba(25,24,22,.25)]">
        <div className="overflow-hidden rounded-[32px] bg-white">
          {net === 'ig' ? (
            <>
              <div className="flex items-center gap-2.5 px-3 pb-2.5 pt-3 text-[13px]">
                {avatar}
                <div>
                  <b className="font-semibold">{handle}</b>
                  <small className="block text-[11px] text-muted">Pré-visualização</small>
                </div>
              </div>
              <div className="relative">
                {n ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={images[idx]} alt={`Slide ${idx + 1}`} className="aspect-[4/5] w-full object-cover" />
                ) : (
                  empty
                )}
                {n > 1 ? (
                  <>
                    {idx > 0 ? (
                      <button type="button" onClick={() => setI(idx - 1)} aria-label="Slide anterior" className="absolute left-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink">‹</button>
                    ) : null}
                    {idx < n - 1 ? (
                      <button type="button" onClick={() => setI(idx + 1)} aria-label="Slide seguinte" className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink">›</button>
                    ) : null}
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">{idx + 1}/{n}</span>
                  </>
                ) : null}
              </div>
              <div className="flex items-center gap-3.5 px-3 pb-1 pt-2.5">
                <HeartIcon className="size-[22px]" />
                <CommentIcon className="size-[22px]" />
                <SendIcon className="size-[22px]" />
                <div className="mx-auto flex gap-1">
                  {n > 1 ? images.map((url, k) => <i key={url} className={`size-1.5 rounded-full ${k === idx ? 'bg-accent' : 'bg-[#d3d0c9]'}`} />) : null}
                </div>
                <BookmarkIcon className="size-[22px]" />
              </div>
              <p className="max-h-40 overflow-y-auto whitespace-pre-wrap px-3 pb-4 pt-1 text-[13px] leading-relaxed">
                <b className="font-semibold">{handle}</b> {caption}
                {tags ? <span className="text-accent">{`\n\n${tags}`}</span> : null}
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 px-3 pb-2.5 pt-3 text-[13px]">
                {avatar}
                <div>
                  <b className="font-semibold">{brandName}</b>
                  <small className="block text-[11px] text-muted">Agora · Público</small>
                </div>
              </div>
              <p className="max-h-32 overflow-y-auto whitespace-pre-wrap px-3 pb-3 text-[13px] leading-relaxed">
                {caption}
                {tags ? <span className="text-accent">{`\n\n${tags}`}</span> : null}
              </p>
              {n === 0 ? empty : n === 1 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images[0]} alt="Imagem" className="aspect-[4/5] w-full object-cover" />
              ) : (
                <div className="grid grid-cols-[2fr_1fr] gap-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={images[0]} alt="Slide 1" className="aspect-[4/5] h-full w-full object-cover" />
                  <div className="grid gap-0.5">
                    {images.slice(1, 3).map((url, k) => (
                      <div key={url} className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Slide ${k + 2}`} className="aspect-[4/5] h-full w-full object-cover" />
                        {k === 1 && n > 3 ? (
                          <span className="absolute inset-0 grid place-items-center bg-black/45 text-lg font-semibold text-white">+{n - 3}</span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="h-4" />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
