import { checkAccounts } from '@/lib/accounts'
import { isAuthorizedCron } from '@/lib/cron-auth'

export const maxDuration = 60

/** Cron diário: verifica os tokens das contas com debug_token e marca as que é preciso voltar a ligar. */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const results = await checkAccounts()
    return Response.json({ checked: results.length, needsReconnect: results.filter((r) => r.status !== 'connected').length, results })
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
