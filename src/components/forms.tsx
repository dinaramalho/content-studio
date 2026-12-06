'use client'

import { useActionState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import type { ActionState } from '@/app/actions'

export function SubmitButton({
  children,
  pendingText,
  className = 'btn-primary',
  name,
  value,
}: {
  children: ReactNode
  pendingText?: string
  className?: string
  name?: string
  value?: string
}) {
  const { pending, data } = useFormStatus()
  // Com vários botões no mesmo formulário, só o que foi carregado mostra o estado de espera.
  const mine = pending && (!name || value === undefined || data?.get(name) === value)
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {mine ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingText ?? 'A trabalhar…'}
        </>
      ) : (
        children
      )}
    </button>
  )
}

/** Formulário ligado a uma Server Action com mensagem de sucesso/erro. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  children: ReactNode
  className?: string
}) {
  const [state, formAction] = useActionState(action, null)
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.message ? (
        <p className={`mt-2 text-sm ${state.ok ? 'text-emerald-700' : 'text-red-700'}`} role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  )
}
