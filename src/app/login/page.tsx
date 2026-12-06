import { signIn } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8 shadow-[0_12px_40px_rgba(25,24,22,.07)]">
        <div className="mb-6 grid size-10 place-items-center rounded-xl bg-ink font-serif text-2xl text-paper">C</div>
        <h1 className="font-serif text-[34px] leading-none">Content Studio</h1>
        <p className="mt-2 text-muted">Entra para continuar.</p>
        <ActionForm action={signIn} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">Palavra-passe</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
          </div>
          <SubmitButton className="btn-primary w-full py-3" pendingText="A entrar…">Entrar</SubmitButton>
        </ActionForm>
      </div>
    </main>
  )
}
