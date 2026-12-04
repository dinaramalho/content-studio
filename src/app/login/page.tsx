import { signIn } from '@/app/actions'
import { ActionForm, SubmitButton } from '@/components/forms'

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8">
        <h1 className="font-serif text-2xl font-semibold">Content Studio</h1>
        <p className="mt-1 text-sm text-stone-500">Entra para continuar.</p>
        <ActionForm action={signIn} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">Palavra-passe</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
          </div>
          <SubmitButton className="btn-primary w-full" pendingText="A entrar…">Entrar</SubmitButton>
        </ActionForm>
      </div>
    </main>
  )
}
