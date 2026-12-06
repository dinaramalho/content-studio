# Arquitetura: Content Studio (as funcionalidades do Blotato, só IG + FB, uso interno)

Entradas: `replica/recon.md`, `replica/features.csv`, `docs/SPEC-meta.md`, `docs/ROADMAP.md` e o código atual.
Data: 2026-12-06. O ponto de partida é o repositório existente: **evoluir, não reescrever**.

## Stack

Mantém-se o stack atual. Não há nada a trocar.

| camada | escolha | porquê |
| --- | --- | --- |
| web | Next.js 16.5 (App Router) + TypeScript, server actions | já existe; ler `node_modules/next/dist/docs/` antes de mexer (AGENTS.md) |
| estilos | Tailwind 4 + tokens de `/replica-design` | já existe |
| base de dados | Supabase Postgres, uma só BD | já existe; RLS "só o dono" em todas as tabelas |
| acesso | **RLS** (`owner_id = auth.uid()`); crons e webhooks com a service role | padrão de 0001; os tokens ficam fora do alcance do cliente (`revoke select` nas colunas) |
| auth | Supabase Auth, utilizador único, `ALLOWED_EMAILS` | já existe |
| Meta | Graph API direta (v27.0), **Facebook Login for Business**, token de Página / utilizador de sistema encriptado (AES-256-GCM, chave `TOKEN_ENC_KEY`) | regras do CLAUDE.md; sem n8n, Blotato nem schedulers de terceiros |
| IA | Anthropic API (Claude), um só fornecedor | já existe; o seletor de modelos do Blotato não traz valor aqui |
| jobs | **Supabase Cron (pg_cron + pg_net)** a chamar `/api/cron/*` com `CRON_SECRET` | já existe (`supabase/cron.sql`); não é scheduler de terceiros |
| vídeo | **Remotion** (composições React) para pré-visualizar no browser (`@remotion/player`) e renderizar no servidor; render em **Vercel Sandbox** (ou Vercel Function com o pacote grande em beta), com o MP4 a ir para o Storage | o editor do Blotato é uma timeline de clips com layout e keyframes, o que corresponde a uma composição Remotion; a mesma timeline em jsonb serve a pré-visualização e o render; slideshow = render de frames-chave para JPEG |
| ficheiros | Supabase Storage, bucket **privado** `media` + URLs assinados de curta duração | spec §4.2; o bucket `slides` público passa a privado |
| pagamentos / email | não há | uso interno; os alertas aparecem na app (estado da conta + registo) |
| alojamento | Vercel (Node.js, Fluid Compute) | já existe |

## Esquema

Está em `replica/schema.sql`, proposta de migração **0004**, ainda **não aplicada**. Passa no parser do Postgres (73 instruções), mas não foi corrida contra uma BD.

São **25 tabelas**:

- **6 existentes**, com alterações: `brands`, `ideas` (passa a `topics`), `content_items`, `publications`, `metrics` (fica só como histórico), `learnings`.
- **19 novas**: `video_projects`, `video_exports`, `accounts`, `schedule_slots`, `context_sources`, `agent_messages`, `prompts`, `metric_snapshots`, `account_daily`, `paid_candidates`, `growth_log`, `lessons_log`, `contacts`, `inbox_threads`, `inbox_messages`, `dm_automations`, `dm_runs`, `webhook_events`, `activity_log` (e 3 objetos de suporte: bucket `media`, `due_metric_snapshots()`, `claim_due_dm_runs()`).

Decisões tomadas, que resolvem o "_↔ diverge_" do roadmap:

- **Mapear, não renomear tudo.** `content_items` corresponde a `contents` da spec, e `publications` mantém o nome. Só `ideas` passa a `topics`, porque ganha campos (pilar, origem).
- **A aprovação humana fica garantida na BD**, com um check que exige `approved_at` para `approved/scheduled/published`. Os conteúdos antigos já aprovados recebem `approved_at = updated_at`.
- **Métricas novas** em `metric_snapshots(publication_id, age, metrics jsonb)`, com `unique (publication_id, age)`. Quando a API devolve vazio guarda-se `metrics = null`, nunca 0. A tabela `metrics` deixa de receber escritas.
- **Publicação por conta:** `publications.account_id` tem um índice único (conteúdo, conta), e o índice único (conta, `scheduled_at`) só se aplica a posts de slot.
- **Automações de DM:** `config` guarda o rascunho e `published_config` a versão em uso, como o "Edit → Save and Publish" do Blotato. O índice `unique (automation_id, trigger_event_id)` impede que o mesmo comentário dispare duas vezes.
- **`webhook_events`** guarda o payload bruto com `unique (source, event_key)`. Processar é sempre idempotente.

Relações: Brand 1-n Account · Brand 1-n Topic 1-n ContentItem 1-n Publication 1-n MetricSnapshot · Account 1-n Publication · Account 1-n DmAutomation 1-n DmRun n-1 Contact · Account 1-n InboxThread 1-n InboxMessage · Brand 1-n ContextSource / Prompt / ScheduleSlot.

## API

Segue o padrão atual: **páginas** (Server Components) + **server actions** em `src/app/actions.ts`, divididas por área quando crescer (`actions/accounts.ts`, …). As rotas HTTP ficam só para crons e webhooks. Todas as ações exigem sessão com email em `ALLOWED_EMAILS` (`proxy.ts`) e o RLS confirma o dono.

As páginas ficam em português, como as atuais:

| página | ecrã Blotato | estado |
| --- | --- | --- |
| `/` → `/painel` | S24 Overview | nova |
| `/criar` | S03–S06 (agente, rascunhos, contexto) | existe; evolui |
| `/conteudos`, `/conteudos/[id]` | S02 Posts, S05 editor | existe |
| `/calendario` | S01 + slots | existe; evolui |
| `/resultados` | S11 Analytics | existe; evolui |
| `/inbox` | S12 | nova |
| `/automacoes`, `/automacoes/[id]` | S13, S14 | nova |
| `/contas` | S15, S16 | nova (hoje há "Detetar contas" em `/marca`) |
| `/prompts` | S18 | nova |
| `/marca` | S20 | existe; mais campos |
| `/registo` | S25 Logs | nova |
| `/videos`, `/videos/[id]` | S26 My Videos, S27 editor | nova |

### F01: criar, aprovar e agendar (núcleo)

| ação / rota | faz | quem | input | output | fluxo |
| --- | --- | --- | --- | --- | --- |
| `generateFromIdea` (existe) → `generateDrafts` | gera 1..n rascunhos com Claude a partir de prompt + contexto ativo + prompt template | dono | brand, topic?, prompt_id?, texto, n | content_items[] em `draft` | F01, F02 |
| `chatWithAgent` | pede uma revisão em linguagem natural (encurtar, mudar tom) | dono | content_item_id?, mensagem | agent_message + rascunho atualizado | F01 |
| `saveContent` (existe) | edita título, legenda, slides, campos do template | dono | id, campos | content_item | F01 |
| `uploadMedia` | URL assinado de upload para `media/{uid}/…` | dono | ficheiro (meta) | path | F01 |
| `submitForReview` | `draft` → `in_review` | dono | id | — | F01 |
| `approveContent` (substitui parte de `decideContent`) | **aprovação explícita**: `approved_at`, `approved_by` | dono | id, canal | content_item `approved` | F01 |
| `schedulePublications` | cria uma publicação por conta: `now` / `at` / `next_slot`; **recusa se não estiver aprovado** | dono | id, account_ids, modo, data? | publications[] | F01, F02 |
| `cancelSchedule` (existe) | cancela | dono | publication id | — | F01 |
| `GET /api/cron/publish` (existe) | `claim_due_publications` → verifica `content_publishing_limit` → container → `status_code` → `media_publish` | cron | — | resultados | F01 |

### F02–F03: semana de posts e slots

| ação | faz | quem | input | output |
| --- | --- | --- | --- | --- |
| `generateWeek` | gera N posts segundo a mistura 70/20/10, com `week_batch` | dono | brand, semana, N (3–5) | content_items[] |
| `createSlot` / `updateSlot` / `deleteSlot` | horário semanal | dono | hora local, dias, contas | schedule_slot |
| `nextFreeSlot` (lib) | próximo slot livre por conta, na hora local da marca, convertido para UTC | servidor | conta, a partir de | timestamptz |

### F04: contexto

| ação | faz | quem | input | output |
| --- | --- | --- | --- | --- |
| `addContextSource` | cria a fonte e extrai o texto em `after()` | dono | tipo, input, instruções, guardar? | context_source `pending` → `ready`/`failed` |
| `toggleContextSource`, `deleteContextSource` | ativa/desativa, apaga | dono | id | — |

Extratores: `text` e `rule` passam diretamente. `article` usa fetch + extração de texto legível. `pdf` usa a API Anthropic, que aceita PDF. `youtube` tem fallback para colar a transcrição (ver "partes que mordem"). `audio` e `web_research` ficam como `could`.

### F06: contas Meta

| rota / ação | faz | quem |
| --- | --- | --- |
| `GET /api/meta/connect` | redireciona para o Facebook Login for Business (`config_id`, `state` com HMAC) | dono |
| `GET /api/meta/callback` | troca o code → token de utilizador de longa duração → `GET /me/accounts` → tokens de Página; encripta e grava `accounts`; subscreve webhooks da página/IG | dono |
| `disconnectAccount` | revoga o token e apaga-o | dono |
| `GET /api/cron/tokens` (diário) | `debug_token` → `status = needs_reconnect` + `activity_log` | cron |

### F07–F08: Inbox e automações de DM

| rota / ação | faz | quem |
| --- | --- | --- |
| `GET /api/meta/webhook` | verificação `hub.challenge` (`META_WEBHOOK_VERIFY_TOKEN`) | Meta |
| `POST /api/meta/webhook` | valida `X-Hub-Signature-256` com o app secret → `insert … on conflict do nothing` em `webhook_events` → responde 200 depressa → processa em `after()` | Meta |
| `replyToComment`, `sendDm` | resposta humana a partir do Inbox (`sent_by = 'human'`) | dono |
| `createAutomation`, `saveAutomation`, `publishAutomation`, `pauseAutomation` | CRUD + publicar (`published_config`) | dono |
| `GET /api/cron/dm` (a cada 5 min) | `claim_due_dm_runs` → follow-ups e expirações (30 dias) | cron |

O processamento de um comentário funciona assim:

1. Faz upsert do contacto e da thread, e grava a mensagem.
2. Procura automações publicadas da conta cujo gatilho e keywords correspondam. As keywords comparam-se sem maiúsculas nem acentos (normalização NFKD).
3. Cria o `dm_run`. O índice único bloqueia repetições.
4. Envia a private reply (opening DM ou mensagem).
5. Faz a public reply, se estiver ativa.
6. Os postbacks e as mensagens fazem o run avançar pelos passos: follow gate, email gate, mensagem, webhook e follow-up.

### F09: métricas, pago, ciclo semanal

| rota / ação | faz | quem |
| --- | --- | --- |
| `GET /api/cron/metrics` (existe, de hora a hora) | `due_metric_snapshots` → insights por tipo (lista de métricas em configuração) → `metric_snapshots`; stories a 6/12/18/24 h | cron |
| `GET /api/cron/account-daily` (diário) | alcance e seguidores → `account_daily` | cron |
| `GET /api/cron/candidates` (de hora a hora) | às 48 h compara guardados+partilhas com a mediana de 30 dias → `paid_candidates` + lê `boost_eligibility_info` | cron |
| `decideCandidate` | promover, anúncio novo ou descartar (**decisão humana**) | dono |
| `writeWeeklyReview` | Claude propõe o growth log e o lessons log; o humano edita e grava | dono |

### F11: editor de vídeo

| ação / rota | faz | quem | input | output |
| --- | --- | --- | --- | --- |
| `createVideoProject` | cria o projeto a partir de um template (código) ou em branco, opcionalmente ligado a um conteúdo | dono | brand, template?, aspect, content_item_id? | video_project |
| `saveTimeline` | grava a timeline com `revision` esperada; recusa se outra aba gravou entretanto | dono | id, timeline, revision | revision nova |
| `renameVideo`, `deleteVideo` | S26 | dono | id | — |
| `uploadMedia` (partilhada) | upload direto do browser para o Storage | dono | ficheiro | path |
| `generateCaptions` | transcreve o áudio do clip (ou alinha o guião) → clips de legenda temporizados | dono | project, clip/guião | clips `caption` |
| `generateClipMedia` | gera media IA de um clip "draft" e acrescenta uma variante | dono | project, clip | variante |
| `exportVideo` | cria `video_exports(queued)` com `unique (project, revision, output)` → render em `after()`/Sandbox → MP4 ou JPEGs em `media/` → anexa ao `content_item.media` | dono | id, output | export |
| `GET /api/cron/exports` (cada minuto, só se houver fila) | recupera renders presos (> 15 min em `rendering`) | cron | — | — |

O editor no cliente (`/videos/[id]`) usa um estado local com histórico de desfazer/refazer, grava com debounce e mostra a pré-visualização em `@remotion/player`. O servidor só recebe a timeline (jsonb) e os uploads.

### Outros

| ação | faz |
| --- | --- |
| `createPrompt` / `updatePrompt` / `duplicatePrompt` / `deletePrompt` | biblioteca de prompts com 5 secções (`{source}`, `{writing_style}`, `{guidelines}`) |
| `saveBrand` (existe) | mais campos: site, localização, fuso |
| `/registo` | lê `activity_log` com filtros de tipo e estado |

**Webhooks recebidos:** Meta (`comments`, `messages`, `messaging_postbacks`, `story_insights`). **Webhooks enviados:** o passo "webhook" de uma automação de DM faz POST para o URL configurado, com timeout de 5 s, uma nova tentativa e registo.

**Jobs (Supabase Cron):**

| job | quando | faz |
| --- | --- | --- |
| publish | `*/5 * * * *` | publica o que está devido |
| metrics | `7 * * * *` | snapshots 24h/48h/7d/30d (+ stories) |
| candidates | `17 * * * *` | candidatos a pago às 48 h |
| dm | `*/5 * * * *` | follow-ups e expirações de DM |
| tokens | `0 6 * * *` | `debug_token` de cada conta |
| account-daily | `30 6 * * *` | `account_daily` |
| cleanup | `0 4 * * *` | apaga `inbox_messages` com mais de 45 dias e `webhook_events` processados com mais de 30 dias |

## As partes que mordem

- **Fusos e hora de verão:** os slots ficam em `local_time` + `brands.timezone` e a conversão para UTC faz-se na data concreta (já existe `lisbonLocalToUtc`). Não se guardam offsets. O calendário mostra a hora da marca, não a do browser.
- **Idempotência:** a Meta reenvia webhooks, por isso existe `unique (source, event_key)`. Os crons podem sobrepor-se: `claim_*` usa `for update skip locked`, e há `unique (publication_id, age)` e `unique (automation_id, trigger_event_id)`. Um container IG criado mas não publicado reaproveita-se pelo `container_id` (expira às 24 h).
- **Corridas:** duas publicações no mesmo slot ficam bloqueadas pelo índice único (conta, hora). Agendar algo não aprovado fica bloqueado pelo check `approval_required`.
- **Limites da Meta:** `content_publishing_limit` antes de cada publicação, nunca fixo. Os rate limits da Graph API leem `X-App-Usage` / `X-Business-Use-Case-Usage` e fazem backoff. `status_code` é consultado 1×/min, até 5 min.
- **Ficheiros:** vídeo de Reels por upload resumível (`rupload.facebook.com`). Corpo das funções Vercel ≤ 4,5 MB, por isso o upload vai do browser **diretamente para o Storage** com URL assinado.
- **Mensagens:** private reply só 1 por comentário e não abre a janela de 24 h, por isso o opening DM com botão. Os botões não aparecem no Instagram desktop. Mensagens ≤ 640 caracteres e rótulos ≤ 20. Exige `instagram_manage_messages`, `pages_messaging` e webhooks subscritos (Standard Access chega para contas próprias; **confirmar na doc da Meta** antes de implementar, como manda o CLAUDE.md).
- **Render de vídeo:** é pesado (CPU, minutos, Chromium + ffmpeg) e não cabe num pedido normal. Faz-se assíncrono, com estado e progresso em `video_exports`, e o MP4 vai diretamente para o Storage. As fontes da marca têm de ficar embutidas. O Reel exportado segue o upload resumível da Meta. Antes de escolher entre Vercel Sandbox e Function grande, confirmar na documentação da Remotion e da Vercel.
- **Extração de YouTube:** não há API oficial de legendas para vídeos de terceiros (a de captions exige ser dono do vídeo). Não se usam scrapers: o utilizador cola a transcrição.
- **RGPD:** o Inbox guarda dados de terceiros (nome de utilizador, mensagens, emails do email gate). A retenção de 45 dias aplica-se por cron. `contacts.email` só entra com consentimento explícito na conversa. Apagar um contacto apaga também as suas mensagens e runs (cascade).
- **Segredos:** `TOKEN_ENC_KEY`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` e `CRON_SECRET` ficam só em variáveis de ambiente. O cliente nunca recebe tokens (`revoke select` nas colunas).
- **Multi-tenant:** não há. Utilizador único com várias marcas, e `owner_id` mantém a porta aberta.

## Ordem de construção

1. **Fatia vertical** (prova Facebook Login + aprovação + publicação por conta):
   - Ecrãs: S15/S16 `/contas`, S05 `/conteudos/[id]`, S06 painel de agendamento, S02 `/conteudos`.
   - Tabelas: `accounts` + alterações a `content_items` e `publications`.
   - Rotas: `/api/meta/connect`, `/api/meta/callback`, `approveContent`, `schedulePublications`, cron publish com `content_publishing_limit`.
   - Fim: ligar a conta da Piano Passion Academy → aprovar um carrossel → publicar agora → ver em "Publicados".
2. **Must** (16 em `features.csv`):
   - `metric_snapshots` com `views` e "sem dados" (cron metrics).
   - Calendário semanal S01.
   - Erros visíveis (`activity_log`, `/registo`).
   - Media privado + URLs assinados.
   - Kit de marca completo (S20).
   - Cron de tokens.
3. **Should:**
   - Contexto (S08).
   - Slots + "próximo slot livre".
   - "Semana de posts".
   - Chat de revisão.
   - Painel `/painel` (S24) e `/resultados` com KPIs (S11).
   - Prompts (S18) com os 7 prompts próprios.
   - Templates de slides com esquema de campos (S10).
   - Reels.
   - **Editor de vídeo (S26/S27):** timeline com upload de clips, texto com estilos e animações, legendas, grupos e exportação Video | Slideshow (`video_projects`, `video_exports`, Remotion).
   - Inbox (S12) + webhooks.
   - `paid_candidates` + `growth_log`/`lessons_log`.
4. **Could:** keyframes, media IA dentro do editor, bancos de imagem/vídeo; automações de DM (S13/S14) com todos os passos; áudio e pesquisa web como contexto; seletor de modelo.
5. **Correções do `/replica-entrepreneur`**, quando correr.
