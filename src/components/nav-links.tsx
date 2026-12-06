'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import { CalendarIcon, ChartIcon, InboxIcon, PaletteIcon, PlusIcon } from '@/components/icons'

const LINKS = [
  { href: '/conteudos', label: 'Revisão', Icon: InboxIcon, badge: true },
  { href: '/criar', label: 'Criar', Icon: PlusIcon },
  { href: '/calendario', label: 'Calendário', Icon: CalendarIcon },
  { href: '/resultados', label: 'Resultados', Icon: ChartIcon },
  { href: '/marca', label: 'Marca', Icon: PaletteIcon },
]

function Links({ pathname, badge }: { pathname: string | null; badge: ReactNode }) {
  return (
    <nav className="flex gap-1.5 md:flex-col">
      {LINKS.map(({ href, label, Icon, badge: hasBadge }) => {
        const active = pathname !== null && pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            title={label}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={`relative grid size-11 place-items-center rounded-xl transition ${
              active ? 'bg-ink-2 text-white' : 'text-[#8c877e] hover:bg-[#2a2825] hover:text-white'
            }`}
          >
            <Icon className="size-5" />
            {hasBadge ? badge : null}
          </Link>
        )
      })}
    </nav>
  )
}

function ActiveLinks({ badge }: { badge: ReactNode }) {
  return <Links pathname={usePathname()} badge={badge} />
}

/** Barra de ícones. O caminho atual só existe em runtime: mostra os links sem destaque enquanto não chega. */
export function NavRail({ badge }: { badge: ReactNode }) {
  return (
    <Suspense fallback={<Links pathname={null} badge={badge} />}>
      <ActiveLinks badge={badge} />
    </Suspense>
  )
}
