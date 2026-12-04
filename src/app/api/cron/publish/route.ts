import { isAuthorizedCron } from '@/lib/cron-auth'
import { publishDue } from '@/lib/publish'

export const maxDuration = 60

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const results = await publishDue(5)
    return Response.json({ processed: results.length, results })
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
