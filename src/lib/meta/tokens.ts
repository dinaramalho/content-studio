import type { Graph } from './graph'

/**
 * Verificação de tokens com GET /debug_token.
 * A Meta exige um app token (`{app-id}|{app-secret}`) ou um token de developer da app como chamador.
 * https://developers.facebook.com/docs/graph-api/reference/debug_token/
 */

export type TokenCheck = {
  valid: boolean
  /** null = a Meta não indica data de expiração por tempo. */
  expiresAt: Date | null
  dataAccessExpiresAt: Date | null
  scopes: string[]
  error: string | null
}

type DebugResponse = {
  data?: {
    is_valid?: boolean
    expires_at?: number
    data_access_expires_at?: number
    scopes?: string[]
    error?: { code?: number; message?: string; subcode?: number }
  }
}

/** Unixtime → Date; 0 ou ausente fica null (a doc não define 0, tratamos como "sem expiração indicada"). */
const unix = (v: number | undefined) => (typeof v === 'number' && v > 0 ? new Date(v * 1000) : null)

export async function debugToken(graph: Graph, inputToken: string, appToken: string): Promise<TokenCheck> {
  const { data = {} } = await graph.get<DebugResponse>('debug_token', { input_token: inputToken }, appToken)
  const expiresAt = unix(data.expires_at)
  const expired = expiresAt !== null && expiresAt.getTime() <= Date.now()
  return {
    valid: data.is_valid === true && !expired,
    expiresAt,
    dataAccessExpiresAt: unix(data.data_access_expires_at),
    scopes: data.scopes ?? [],
    error: data.error?.message ?? (data.is_valid === true ? (expired ? 'Token expirado.' : null) : 'A Meta indica que o token não é válido.'),
  }
}

/** Permissões mínimas para o que a app faz hoje (publicar e ler métricas). */
export const REQUIRED_SCOPES: Record<'instagram' | 'facebook', string[]> = {
  instagram: ['instagram_basic', 'instagram_content_publish'],
  facebook: ['pages_manage_posts'],
}

export function missingScopes(platform: 'instagram' | 'facebook', scopes: string[]): string[] {
  return REQUIRED_SCOPES[platform].filter((s) => !scopes.includes(s))
}
