'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense } from 'react'

const LINKS = [
  { href: '/', label: 'Painel' },
  { href: '/ideias', label: 'Ideias' },
  { href: '/conteudos', label: 'Revisão' },
  { href: '/calendario', label: 'Calendário' },
  { href: '/resultados', label: 'Resultados' },
  { href: '/marca', label: 'Marca' },
]

function Links({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {LINKS.map((l) => {
        const active = pathname !== null && (l.href === '/' ? pathname === '/' : pathname.startsWith(l.href))
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm ${active ? 'bg-ink text-white' : 'text-stone-600 hover:bg-soft'}`}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}

function ActiveLinks() {
  return <Links pathname={usePathname()} />
}

/** O caminho atual só existe em runtime: mostra os links sem destaque enquanto não chega. */
export function NavLinks() {
  return (
    <Suspense fallback={<Links pathname={null} />}>
      <ActiveLinks />
    </Suspense>
  )
}
