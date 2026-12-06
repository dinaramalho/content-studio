import type { ReactNode } from 'react'
import { CHANNEL_LABEL, STATUS_LABEL, type Channel, type ContentStatus } from '@/lib/types'

/** Cabeçalho das páginas de largura total (Criar, Calendário, Resultados, Marca). */
export function PageHeader({ title, eyebrow, subtitle, children }: { title: string; eyebrow?: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="text-muted">{eyebrow}</p> : null}
        <h1 className="mt-1 font-serif text-[42px] leading-none tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-2 text-muted">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  )
}

/** Contentor das páginas de largura total. */
export function Page({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <div className={`mx-auto px-5 py-8 md:px-12 md:py-10 ${narrow ? 'max-w-3xl' : 'max-w-6xl'}`}>{children}</div>
}

export function Skeleton({ className = 'h-40' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-line/60 ${className}`} />
}

export const STATUS_STYLE: Record<ContentStatus, string> = {
  draft: 'bg-[#fff3c9] text-[#85600a]',
  in_review: 'bg-[#fff3c9] text-[#85600a]',
  approved: 'bg-[#e3f1fb] text-[#145b8a]',
  scheduled: 'bg-[#efe9fd] text-[#5b33b8]',
  published: 'bg-[#e5f4ea] text-[#1d6b39]',
  rejected: 'bg-[#ebe9e4] text-[#5f5b54]',
  failed: 'bg-[#fde4e1] text-[#a3261b]',
}
export function StatusBadge({ status }: { status: ContentStatus }) {
  return <span className={`badge ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
}

export const CHANNEL_STYLE: Record<Channel, string> = {
  organic: 'bg-[#e5f4ea] text-[#1d6b39]',
  paid: 'bg-[#fdebdc] text-[#a24a12]',
  both: 'bg-accent-soft text-accent',
}
export function ChannelBadge({ channel, prefix }: { channel: Channel; prefix?: string }) {
  return (
    <span className={`badge ${CHANNEL_STYLE[channel]}`}>
      {prefix}
      {prefix ? CHANNEL_LABEL[channel].toLowerCase() : CHANNEL_LABEL[channel]}
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card p-10 text-center text-muted">{children}</div>
}

/** Mensagem do Claude (sugestão de canal, explicações). */
export function ClaudeNote({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-[14px] rounded-bl-[4px] bg-paper p-3.5 text-[13.5px] leading-relaxed">
      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold">
        <span className="grid size-5 place-items-center rounded-md bg-claude text-[11px] text-white">C</span>
        {title}
      </div>
      {children}
    </div>
  )
}

/** Título de secção numerado do painel de decisão. */
export function StepTitle({ n, children }: { n?: number; children: ReactNode }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">
      {n ? <span className="grid size-5 place-items-center rounded-full bg-ink text-[11px] tracking-normal text-white">{n}</span> : null}
      {children}
    </h3>
  )
}
