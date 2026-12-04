import { isAuthorizedCron } from '@/lib/cron-auth'
import { collectMetrics } from '@/lib/publish'

export const maxDuration = 60

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  try {
    return Response.json(await collectMetrics(25))
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
