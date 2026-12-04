import type { ReactNode } from 'react'
import { CHANNEL_LABEL, STATUS_LABEL, type Channel, type ContentStatus } from '@/lib/types'

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-serif text-3xl font-semibold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-stone-500">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  )
}

export function Skeleton({ className = 'h-40' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-soft ${className}`} />
}

const STATUS_STYLE: Record<ContentStatus, string> = {
  draft: 'bg-amber-100 text-amber-800',
  approved: 'bg-sky-100 text-sky-800',
  scheduled: 'bg-violet-100 text-violet-800',
  published: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-stone-200 text-stone-600',
  failed: 'bg-red-100 text-red-800',
}
export function StatusBadge({ status }: { status: ContentStatus }) {
  return <span className={`badge ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
}

const CHANNEL_STYLE: Record<Channel, string> = {
  organic: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  paid: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200',
  both: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
}
const CHANNEL_DOT: Record<Channel, string> = { organic: '🟢', paid: '🟠', both: '🔵' }
export function ChannelBadge({ channel, prefix }: { channel: Channel; prefix?: string }) {
  return (
    <span className={`badge ${CHANNEL_STYLE[channel]}`}>
      {CHANNEL_DOT[channel]} {prefix}
      {CHANNEL_LABEL[channel]}
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card p-8 text-center text-sm text-stone-500">{children}</div>
}
