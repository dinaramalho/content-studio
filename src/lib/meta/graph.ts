/**
 * Cliente mínimo da Meta Graph API (Instagram + Facebook Pages).
 * Sem dependências: recebe o token, a versão e (opcionalmente) um fetch, para ser testável.
 */

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
    readonly subcode?: number,
    readonly fbtraceId?: string,
  ) {
    super(message)
    this.name = 'MetaApiError'
  }

  /** Erros que vale a pena repetir mais tarde (limites, falhas temporárias). */
  get retryable(): boolean {
    return this.status >= 500 || this.code === 4 || this.code === 17 || this.code === 32 || this.code === 613 || this.code === 2
  }
}

type Params = Record<string, string | number | boolean | undefined>

export type GraphOptions = {
  accessToken: string
  version: string
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}

export class Graph {
  private readonly base: string
  private readonly fetchImpl: typeof fetch
  readonly sleep: (ms: number) => Promise<void>

  constructor(private readonly opts: GraphOptions) {
    this.base = `https://graph.facebook.com/${opts.version}`
    this.fetchImpl = opts.fetchImpl ?? fetch
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  }

  async get<T>(path: string, params: Params = {}, token = this.opts.accessToken): Promise<T> {
    const url = new URL(`${this.base}/${path.replace(/^\//, '')}`)
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v))
    return this.send<T>(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` } })
  }

  async post<T>(path: string, params: Params = {}, token = this.opts.accessToken): Promise<T> {
    const url = new URL(`${this.base}/${path.replace(/^\//, '')}`)
    const body = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v))
    return this.send<T>(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
  }

  private async send<T>(url: URL, init: RequestInit): Promise<T> {
    const res = await this.fetchImpl(url, init)
    const text = await res.text()
    let json: unknown
    try {
      json = text ? JSON.parse(text) : {}
    } catch {
      throw new MetaApiError(`Resposta inválida da Meta (${res.status}): ${text.slice(0, 200)}`, res.status)
    }
    const err = (json as { error?: { message?: string; code?: number; error_subcode?: number; fbtrace_id?: string; error_user_msg?: string } }).error
    if (!res.ok || err) {
      throw new MetaApiError(
        err?.error_user_msg || err?.message || `Erro HTTP ${res.status}`,
        res.status,
        err?.code,
        err?.error_subcode,
        err?.fbtrace_id,
      )
    }
    return json as T
  }
}
