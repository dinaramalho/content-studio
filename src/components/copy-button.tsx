'use client'

import { useState } from 'react'

/** Copia texto para a área de transferência e confirma durante 2 s. */
export function CopyButton({ text, label = 'Copiar', className = 'btn-ghost' }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'error'>('idle')
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setState('ok')
        } catch {
          setState('error')
        }
        setTimeout(() => setState('idle'), 2000)
      }}
    >
      {state === 'ok' ? 'Copiado ✓' : state === 'error' ? 'Não foi possível copiar' : label}
    </button>
  )
}
