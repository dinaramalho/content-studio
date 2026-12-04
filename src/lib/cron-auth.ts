import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { env } from '@/lib/env'

/** Confirma o "Authorization: Bearer <CRON_SECRET>" em tempo constante. */
export function isAuthorizedCron(request: Request): boolean {
  const header = request.headers.get('authorization') ?? ''
  const expected = Buffer.from(`Bearer ${env().CRON_SECRET}`)
  const received = Buffer.from(header)
  return received.length === expected.length && timingSafeEqual(received, expected)
}
