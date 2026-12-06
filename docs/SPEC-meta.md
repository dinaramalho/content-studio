# Content Studio — Especificação da integração Meta

> Referência permanente do desenvolvimento. Os pontos marcados com ⚠️ dependem da documentação da Meta, que muda com frequência: **confirmar em developers.facebook.com antes de mexer em endpoints**. A secção [Verificação da documentação Meta](#verificação-da-documentação-meta) regista a última confirmação.

---

## 1. Objetivo do produto

Plataforma própria (não uma ferramenta de terceiros) para:

1. **Criar** conteúdos para redes sociais (carrosséis, reels, imagens, stories).
2. **Publicar** diretamente na Meta (Instagram e Página de Facebook) através da Graph API, **sem intermediários** (sem Blotato e sem n8n).
3. **Recolher métricas** (visualizações, alcance, guardados, partilhas, etc.) e acompanhar o desempenho.
4. **Decidir** que conteúdos ficam só no orgânico e quais passam a pago (anúncios).

Primeiro cliente/conta: **Piano Passion Academy**. Depois: apps de música (**Strings Mentor**, **PianoBoo**).

## 2. Stack

- **Next.js** (App Router) na **Vercel**
- **Supabase** (Postgres, Auth, Storage, Edge Functions, pg_cron)
- **Anthropic API** (Claude) para gerar texto, guiões e carrosséis
- **Proibido:** n8n, Blotato ou outros schedulers de terceiros

## 3. Metodologia de conteúdo

Inspirada no sistema de Nate Herk, adaptada.

**Pipeline:** banco de temas → pesquisa → construção → revisão humana → publicação → métricas → revisão semanal → ajuste das skills/prompts.

**Adaptações obrigatórias:**

- **Conteúdo intemporal/educativo**, não reativo a notícias. Fonte de ideias = banco de temas: erros comuns, exercícios, curiosidades de repertório, perguntas dos comentários, o que funciona em contas de referência do nicho.
- **Aprovação humana sempre.** Nada é publicado sem aprovação explícita. Ritmo alvo: lote semanal, **3–5 posts/semana**.
- **Mistura sugerida:** 70% valor (dicas/exercícios), 20% humor/leve, 10% produto.
- **Métrica principal = conversões** (inscrições, downloads, leads), não likes. **Cada link publicado leva UTM.**
- **Revisão semanal** com dois registos persistidos:
  - **growth log** — o que fizemos e resultados;
  - **lessons log** — o que funcionou/não funcionou e o que muda.
- **Identidade visual fixa** (templates próprios e assets da marca); geração de imagens por IA só como complemento.
- **Rigor pedagógico:** conteúdo técnico de música tem de ser revisto por quem domina o instrumento.
- **Fase futura:** automação comentário → DM ("comenta PALAVRA e envio-te X"), opcionalmente só depois de seguir a conta.

## 4. Integração Meta — decisões técnicas

### 4.1 Login / acesso

- Usar **Facebook Login for Business** (não "Instagram Login"): um só token cobre Instagram, Página de Facebook e Marketing API (anúncios).
  - ⚠️ Com Instagram Login, os webhooks de insights não são suportados.
- As contas são nossas → basta **Standard Access**, sem App Review nem Business Verification. (Advanced Access só seria preciso para servir contas de terceiros.)
- ⚠️ **Permissões previstas** (confirmar nomes atuais):
  - `instagram_basic`
  - `instagram_content_publish`
  - `instagram_manage_insights`
  - `instagram_manage_comments`
  - `instagram_manage_messages` (fase DM)
  - `pages_show_list`
  - `pages_read_engagement`
  - `pages_manage_posts`
  - `read_insights`
  - `business_management`
  - `ads_read`, `ads_management` (fase pago)
- **Token de longa duração (~60 dias):** cron de renovação automática + alerta se falhar. Tokens guardados **encriptados**, **nunca no cliente**.
  - ⚠️ _Corrigido em 2026-12-06:_ o token de utilizador de longa duração do Facebook **não pode ser renovado por cron** (só se estende quando o utilizador usa a app; depois de expirar, é preciso novo login). Por isso:
    - o **token de Página** obtido com um token de utilizador de longa duração (`GET /{user-id}/accounts`) **não expira** → é este que se usa para Instagram e Página;
    - para a Marketing API, usar **token de utilizador de sistema** (não expira por omissão) ou pedir novo login antes dos 60 dias;
    - o cron passa a ser de **verificação** (`debug_token`: validade, expiração, permissões) com alerta para voltar a ligar a conta, não de renovação.
- Permissões novas que podem vir a ser úteis: `instagram_manage_contents` (apagar media) e `instagram_manage_engagement` (gostos em media e comentários). Os scopes `instagram_business_*` são só do Instagram Login — **não usar**.

### 4.2 Publicação no Instagram

- **Fluxo:** `POST /{ig-user-id}/media` (criar container) → verificar `status_code` até `FINISHED` → `POST /{ig-user-id}/media_publish`.
  - Estados possíveis: `IN_PROGRESS`, `FINISHED`, `ERROR`, `EXPIRED`, `PUBLISHED`. A Meta recomenda verificar 1×/min durante no máximo 5 min.
- **Carrossel:** criar um container por item, depois o container do carrossel, depois publicar.
  - Um carrossel conta como **1 post** no limite.
  - Até **20 itens** (imagens, vídeos ou misto). A documentação não diz se um reel pode ser item; tratar itens de vídeo como vídeo de carrossel, não como reel.
- Containers **expiram ao fim de 24 h** se não forem publicados.
- ⚠️ **Limite diário:** a documentação da Meta indica 50 e 100 posts publicados via API por 24 h (rolante) em sítios diferentes. **Não fixar no código:** consultar sempre `GET /{ig-user-id}/content_publishing_limit` antes de publicar.
  - _Confirmado em 2026-12-06:_ a mesma página diz 100 (secção de rate limit) e 50 (secção de carrosséis). A regra mantém-se: ler o valor (`quota_total`) em tempo de execução.
- **Imagens/vídeos:** a Meta vai buscar a um URL público → Supabase Storage com **URL assinado de curta duração**.
- **Vídeo/reels:** usar o upload resumível (`POST https://rupload.facebook.com/ig-api-upload/{container-id}`, com `upload_type=resumable`). Só disponível com Facebook Login for Business.
- `media_url` pode vir omitido em vídeos/reels com áudio protegido por direitos de autor → tratar como opcional.
- Campos recentes a considerar: `alt_text`, `is_ai_generated`, Trial Reels (`trial_params`).

### 4.3 Métricas (insights)

- ⚠️ **Usar `views`.** Não usar `impressions`, `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` nem `video_views`: estão descontinuadas (desde 21/04/2025; `impressions` dá erro em media criada depois de 02/07/2024).
- **Métricas por tipo:**

  | Tipo | Métricas |
  |---|---|
  | FEED | `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `total_interactions`, `profile_visits`, `profile_activity`, `follows`, `reposts`, `facebook_views`, `total_likes`, `total_comments`, `total_views` |
  | REELS | `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `total_interactions`, `reposts`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate`, `crossposted_views`, `facebook_views`, `total_likes`, `total_comments`, `total_views` — **sem** `profile_visits`, `profile_activity`, `follows` |
  | STORY | `views`, `reach`, `replies`, `navigation`, `shares`, `follows`, `profile_visits`, `profile_activity`, `total_interactions`, `reposts`, `facebook_views`, `total_views`, `link_clicks` (só Facebook Login) |

  _Corrigido em 2026-12-06._ A lista de métricas é configuração, não código: pedir só as válidas para o tipo, ou a API dá erro.

- **Carrosséis:** não há insights para os itens individuais, só para o carrossel no todo.
- Dados podem ter **até 48 h de atraso**; ficam disponíveis **até 2 anos**.
- **Sem dados, a API devolve conjunto vazio, não 0** → guardar como "sem dados", **nunca como zero**.
- **Stories:** métricas só existem **24 h** → recolher antes de expirarem (ou usar o webhook `story_insights`).
  - Valores de stories abaixo de 5 dão erro (código 10).
  - Na Europa e no Japão, `replies` em stories devolve 0.
- Para decidir o que promover, dar **mais peso a guardados e partilhas** do que a likes.

### 4.4 Orgânico → pago

- ⚠️ **Carrosséis não podem ser impulsionados (boost).** Para promover um carrossel vencedor, criar um **anúncio novo na Marketing API** com os mesmos criativos. Reels e imagens únicas podem ser promovidos a partir do post existente.
  - _Em dúvida desde 2026-12-06:_ o guia atual da Marketing API ("Use posts as ads") diz que se podem criar anúncios a partir de "foto única, vídeo, **carrossel** ou reel" (e stories ativas), com `source_instagram_media_id`. Fontes de terceiros ainda dizem que carrosséis não fazem boost.
  - **Regra prática:** antes de promover, ler o campo `boost_eligibility_info` da media. Se for elegível, usar o post existente; se não, criar anúncio novo com os mesmos criativos (fallback que serve para qualquer tipo).
  - Não elegíveis: música com direitos de autor, elementos interativos (filtros, GIF stickers, reels com elementos tocáveis).
- **Regra inicial de candidatura (configurável):** às 48 h, post com **guardados + partilhas acima da mediana dos últimos 30 dias** → marcado como "candidato a pago".
- **A decisão final é sempre humana.**

## 5. Modelo de dados (proposta inicial)

| Tabela | Conteúdo |
|---|---|
| `accounts` | contas ligadas (IG user id, page id, ad account id, token encriptado, expiração) |
| `topics` | banco de temas (tema, pilar, estado, origem) |
| `contents` | peça criada (tipo, texto, legenda, assets, estado: rascunho / em revisão / aprovado / agendado / publicado) |
| `publications` | onde e quando saiu (`content_id`, `account_id`, `ig_media_id`, permalink, `published_at`, UTM) |
| `metric_snapshots` | `publication_id`, `captured_at`, `age` (24h/48h/7d/30d), `metrics jsonb` — jsonb porque a Meta muda nomes de métricas |
| `account_daily` | alcance e seguidores por dia |
| `paid_candidates` | posts sinalizados para pago e decisão tomada |
| `growth_log`, `lessons_log` | revisões semanais |

## 6. Recolha de métricas (sem n8n)

- **pg_cron + Edge Functions:** corrida de hora a hora que vai buscar snapshots às publicações que atingiram 24h / 48h / 7d / 30d.
- **Stories:** recolher de 6 em 6 h durante as primeiras 24 h.
- Respeitar os **rate limits** da Graph API e **registar erros**.

---

## Verificação da documentação Meta

**Última verificação: 2026-12-06.** Versão atual da Graph API: **v27.0** (4/11/2026). O código tem `META_GRAPH_VERSION` por omissão `v25.0` — atualizar.

| Ponto ⚠️ | Resultado | Nota |
|---|---|---|
| Webhooks de insights só com Facebook Login | Confirmado | `story_insights` não existe com Instagram Login |
| Standard Access chega para contas próprias | Confirmado | Advanced Access exige App Review + Business Verification |
| Nomes das permissões | Confirmado | Nenhuma descontinuada; há `instagram_manage_contents` e `instagram_manage_engagement` novas |
| Renovação automática do token de 60 dias | **Mudou** (premissa errada) | Token de utilizador não se renova por API; usar token de Página (não expira) / utilizador de sistema |
| Limite diário 50 vs 100 | Mantém-se ambíguo | Consultar `content_publishing_limit` |
| Itens de carrossel | **Mudou** | Até 20; vídeos permitidos |
| Métricas `views` / descontinuadas | Confirmado | `impressions` ainda funciona em media anterior a 02/07/2024 |
| Métricas por tipo | **Mudou** | Novas métricas; REELS sem `profile_*`/`follows` |
| `replies` de stories a 0 | **Mudou** | Europa **e Japão** |
| Carrosséis sem boost | **Em dúvida** | Usar `boost_eligibility_info` + fallback |

Fontes: [Graph API changelog](https://developers.facebook.com/docs/graph-api/changelog) · [Instagram Platform changelog](https://developers.facebook.com/docs/instagram-platform/changelog) · [Content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing) · [Media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights) · [Webhook fields](https://developers.facebook.com/documentation/instagram-platform/webhooks/fields) · [Permissions](https://developers.facebook.com/docs/permissions) · [Long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived) · [Facebook Login for Business](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business) · [Use posts as ads](https://developers.facebook.com/documentation/ads-commerce/instagram/ads-api/guides/use-posts-as-ads)

Não foi possível abrir o artigo do Business Help Center sobre boost de carrosséis.
