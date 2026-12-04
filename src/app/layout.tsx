import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Content Studio',
  description: 'Criar, rever, publicar e medir conteúdos — orgânico e pago.',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-PT" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  )
}
