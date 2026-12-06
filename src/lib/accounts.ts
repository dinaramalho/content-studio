import 'server-only'
import { env } from '@/lib/env'
import { Graph, MetaApiError } from '@/lib/meta/graph'
import { debugToken, missingScopes } from '@/lib/meta/tokens'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { decryptToken, encryptToken, fromBytea, parseKey, toBytea } from '@/lib/token-crypto'
import type { Platform } from '@/lib/types'

/**
 * Contas sociais (public.accounts). Os tokens só existem desencriptados em memória, no servidor:
 * o cliente nunca tem acesso às colunas token_* (ver migração 0004) e aqui só se usa a service role.
 */

export type Account = {
  id: string
  owner_id: string
  brand_id: string
  platform: Platform
  external_id: string
  page_id: string | null
  username: string | null
  token_expires_at: string | null
  scopes: string[]
  status: 'connected' | 'needs_reconnect' | 'revoked'
  last_checked_at: string | null
  last_error: string | null
}

type AccountRow = Account & { token_ciphertext: string | null; token_iv: string | null }

const key = () => parseKey(env().TOKEN_ENC_KEY)

export function graphWith(accessToken: string): Graph {
  return new Graph({ accessToken, version: env().META_GRAPH_VERSION })
}

function strip(row: AccountRow): Account {
  const account: Partial<AccountRow> = { ...row }
  delete account.token_ciphertext
  delete account.token_iv
  return account as Account
}

function tokenOf(row: AccountRow): string {
  if (!row.token_ciphertext || !row.token_iv) throw new Error(`A conta ${row.username ?? row.external_id} não tem token guardado.`)
  return decryptToken(fromBytea(row.token_ciphertext), fromBytea(row.token_iv), key())
}

export function encryptForDb(token: string) {
  const { ciphertext, iv } = encryptToken(token, key())
  return { token_ciphertext: toBytea(ciphertext), token_iv: toBytea(iv) }
}

/** Conta + Graph já autenticado com o token dela. */
export type ConnectedAccount = { account: Account; graph: Graph; token: string }

async function load(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<ConnectedAccount | null> {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  if (!data) return null
  const row = data as AccountRow
  const token = tokenOf(row)
  return { account: strip(row), graph: graphWith(token), token }
}

export async function accountById(id: string): Promise<ConnectedAccount | null> {
  return load(supabaseAdmin().from('accounts').select('*').eq('id', id).maybeSingle())
}

/** A conta ligada da marca nessa plataforma (a mais recente, se houver várias). */
export async function accountFor(brandId: string, platform: Platform): Promise<ConnectedAccount | null> {
  return load(
    supabaseAdmin()
      .from('accounts')
      .select('*')
      .eq('brand_id', brandId)
      .eq('platform', platform)
      .neq('status', 'revoked')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  )
}

/** ids das contas por plataforma, para ligar as publicações às contas ao agendar. */
export async function accountIdsFor(brandId: string): Promise<Partial<Record<Platform, string>>> {
  const { data, error } = await supabaseAdmin()
    .from('accounts')
    .select('id, platform')
    .eq('brand_id', brandId)
    .neq('status', 'revoked')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const out: Partial<Record<Platform, string>> = {}
  for (const a of data ?? []) out[a.platform as Platform] ??= a.id
  return out
}

export type CheckResult = { id: string; label: string; status: Account['status']; changed: boolean; error: string | null }

/**
 * Cron diário: verifica cada token com debug_token. Token inválido ou expirado → needs_reconnect
 * (o token de utilizador não se renova por API: alguém tem de voltar a ligar a conta).
 * Erros temporários da Meta não mudam o estado.
 */
export async function checkAccounts(): Promise<CheckResult[]> {
  const e = env()
  if (!e.META_APP_ID || !e.META_APP_SECRET) throw new Error('Faltam META_APP_ID e META_APP_SECRET para verificar os tokens.')
  const appToken = `${e.META_APP_ID}|${e.META_APP_SECRET}`
  const admin = supabaseAdmin()
  const { data, error } = await admin.from('accounts').select('*').neq('status', 'revoked')
  if (error) throw new Error(error.message)

  const graph = graphWith(appToken)
  const results: CheckResult[] = []
  for (const row of (data ?? []) as AccountRow[]) {
    const label = `${row.platform} ${row.username ?? row.external_id}`
    let status: Account['status'] = row.status
    let lastError: string | null = null
    let patch: Record<string, unknown> = {}
    try {
      const check = await debugToken(graph, tokenOf(row), appToken)
      if (check.valid) {
        status = 'connected'
        const missing = missingScopes(row.platform, check.scopes)
        lastError = missing.length ? `Faltam permissões: ${missing.join(', ')}` : null
      } else {
        status = 'needs_reconnect'
        lastError = check.error
      }
      patch = { scopes: check.scopes, token_expires_at: check.expiresAt?.toISOString() ?? null }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
      // Falha temporária da Meta: regista o erro mas não marca a conta para voltar a ligar.
      if (!(err instanceof MetaApiError) || !err.retryable) status = 'needs_reconnect'
    }

    const changed = status !== row.status
    const { error: upErr } = await admin
      .from('accounts')
      .update({ ...patch, status, last_error: lastError, last_checked_at: new Date().toISOString() })
      .eq('id', row.id)
    if (upErr) lastError = `${lastError ?? ''} (gravar: ${upErr.message})`.trim()
    if (changed) {
      await admin.from('activity_log').insert({
        owner_id: row.owner_id,
        kind: 'account',
        status: status === 'connected' ? 'success' : 'failed',
        subject_id: row.id,
        message: status === 'connected' ? `${label}: ligação reposta.` : `${label}: é preciso voltar a ligar a conta.`,
        detail: { error: lastError },
      })
    }
    results.push({ id: row.id, label, status, changed, error: lastError })
  }
  return results
}

type MePage = { id: string; name: string; access_token?: string; instagram_business_account?: { id: string; username?: string } }
type BrandRef = { id: string; owner_id: string; ig_user_id: string | null; fb_page_id: string | null }

/**
 * Liga as contas da marca com um token da Meta (do login no browser ou do servidor). Guarda, encriptados:
 *  - Facebook: o token da Página (vem de /me/accounts);
 *  - Instagram: o token recebido (utilizador de sistema ou utilizador de longa duração).
 * Escolhe a página pelos IDs da marca; sem IDs, só avança se o token tiver uma única página.
 */
export async function connectWithToken(brand: BrandRef, token: string): Promise<{ connected: string[]; pages: MePage[] }> {
  const e = env()
  const g = graphWith(token)
  const res = await g.get<{ data?: MePage[] }>('me/accounts', { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 50 })
  const pages = res.data ?? []
  if (pages.length === 0) {
    throw new Error('A Meta não devolveu nenhuma Página para este login. No login, escolhe a Página (e a conta de Instagram) a que a app pode aceder.')
  }

  const page =
    pages.find((p) => p.id === brand.fb_page_id) ??
    pages.find((p) => brand.ig_user_id && p.instagram_business_account?.id === brand.ig_user_id) ??
    (!brand.fb_page_id && !brand.ig_user_id && pages.length === 1 ? pages[0] : undefined)
  const publicPage = (p: MePage): MePage => ({ id: p.id, name: p.name, instagram_business_account: p.instagram_business_account })
  if (!page) return { connected: [], pages: pages.map(publicPage) }

  // Permissões e expiração, se houver app token para o debug_token.
  const appToken = e.META_APP_ID && e.META_APP_SECRET ? `${e.META_APP_ID}|${e.META_APP_SECRET}` : null
  const inspect = async (t: string) => {
    if (!appToken) return { scopes: [] as string[], token_expires_at: null, last_checked_at: null }
    const c = await debugToken(graphWith(appToken), t, appToken)
    if (!c.valid) throw new Error(`Token rejeitado pela Meta: ${c.error}`)
    return { scopes: c.scopes, token_expires_at: c.expiresAt?.toISOString() ?? null, last_checked_at: new Date().toISOString() }
  }

  const rows: Record<string, unknown>[] = []
  if (page.access_token) {
    rows.push({ platform: 'facebook', external_id: page.id, page_id: page.id, username: page.name, ...encryptForDb(page.access_token), ...(await inspect(page.access_token)) })
  }
  const ig = page.instagram_business_account
  if (ig) {
    rows.push({ platform: 'instagram', external_id: ig.id, page_id: page.id, username: ig.username ?? null, ...encryptForDb(token), ...(await inspect(token)) })
  }
  if (rows.length === 0) throw new Error(`A Página ${page.name} veio sem token nem conta de Instagram ligada.`)

  const admin = supabaseAdmin()
  const connected: string[] = []
  for (const row of rows) {
    const { error } = await admin
      .from('accounts')
      .upsert(
        { ...row, owner_id: brand.owner_id, brand_id: brand.id, status: 'connected', last_error: null },
        { onConflict: 'owner_id,platform,external_id' },
      )
    if (error) throw new Error(error.message)
    connected.push(row.platform === 'facebook' ? `Página ${page.name}` : `Instagram @${ig?.username ?? ig?.id}`)
  }
  // Mantém os IDs da marca alinhados com as contas ligadas.
  await admin.from('brands').update({ fb_page_id: page.id, ig_user_id: ig?.id ?? brand.ig_user_id }).eq('id', brand.id)
  return { connected, pages: pages.map(publicPage) }
}

/** Alternativa sem browser: liga com o token de utilizador de sistema guardado no servidor (META_ACCESS_TOKEN). */
export async function connectFromServerToken(brand: BrandRef) {
  const token = env().META_ACCESS_TOKEN
  if (!token) throw new Error('Não há META_ACCESS_TOKEN no servidor para ligar as contas.')
  return connectWithToken(brand, token)
}

export function describePages(pages: MePage[]): string {
  return pages
    .map((p) => `${p.name} — página ${p.id}` + (p.instagram_business_account ? ` · Instagram @${p.instagram_business_account.username ?? '?'} ${p.instagram_business_account.id}` : ' · sem Instagram ligado'))
    .join('\n')
}
