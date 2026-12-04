import type { Metadata } from 'next'
import { Instrument_Sans, Instrument_Serif } from 'next/font/google'
import './globals.css'

const sans = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument-sans' })
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', variable: '--font-instrument-serif' })

export const metadata: Metadata = {
  title: 'Content Studio',
  description: 'Criar, rever, publicar e medir conteúdos — orgânico e pago.',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-PT" className={`h-full antialiased ${sans.variable} ${serif.variable}`}>
      <body className="min-h-full font-sans text-sm">{children}</body>
    </html>
  )
}
