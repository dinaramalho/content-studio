import 'server-only'
import { timingSafeEqual } from 'node:crypto'

/** Cookie que guarda o `state` (anti-CSRF) e a marca entre o pedido de login e o callback. */
export const STATE_COOKIE = 'meta_oauth_state'
export const STATE_MAX_AGE = 600 // 10 min para completar o login

export function callbackUrl(origin: string): string {
  return `${origin}/api/meta/callback`
}

export function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Volta à página Marca com uma mensagem (sem tokens nem detalhes sensíveis no URL). */
export function backToBrand(origin: string, kind: 'ok' | 'erro', message: string): URL {
  const url = new URL('/marca', origin)
  url.searchParams.set('meta', kind)
  url.searchParams.set('msg', message.slice(0, 600))
  return url
}
