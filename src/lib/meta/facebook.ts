import { Graph } from './graph'

/**
 * Publicação numa Página de Facebook.
 * Usa o token da página (obtido a partir do token de utilizador de sistema).
 * Várias imagens: carrega cada foto sem publicar e depois cria um post com attached_media.
 */

const pageTokenCache = new Map<string, string>()

export async function getPageToken(graph: Graph, pageId: string): Promise<string> {
  const cached = pageTokenCache.get(pageId)
  if (cached) return cached
  const { access_token } = await graph.get<{ access_token?: string }>(pageId, { fields: 'access_token' })
  if (!access_token) {
    throw new Error('Não foi possível obter o token da página. Confirma que o utilizador de sistema tem a página atribuída.')
  }
  pageTokenCache.set(pageId, access_token)
  return access_token
}

/**
 * `pageToken`: token de Página guardado em accounts. Se faltar, obtém-se a partir do token do Graph
 * (utilizador de sistema com a página atribuída).
 */
export async function publishFacebook(
  graph: Graph,
  pageId: string,
  imageUrls: string[],
  message: string,
  pageToken?: string,
): Promise<{ postId: string; permalink: string | null }> {
  if (imageUrls.length === 0) throw new Error('Não há imagens para publicar.')
  pageToken ??= await getPageToken(graph, pageId)

  let postId: string
  if (imageUrls.length === 1) {
    const res = await graph.post<{ id: string; post_id?: string }>(`${pageId}/photos`, { url: imageUrls[0], message }, pageToken)
    postId = res.post_id ?? res.id
  } else {
    const params: Record<string, string> = { message }
    for (const [i, url] of imageUrls.entries()) {
      const { id } = await graph.post<{ id: string }>(`${pageId}/photos`, { url, published: false }, pageToken)
      params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id })
    }
    postId = (await graph.post<{ id: string }>(`${pageId}/feed`, params, pageToken)).id
  }

  let permalink: string | null = null
  try {
    permalink = (await graph.get<{ permalink_url?: string }>(postId, { fields: 'permalink_url' }, pageToken)).permalink_url ?? null
  } catch {
    // não crítico
  }
  return { postId, permalink }
}
