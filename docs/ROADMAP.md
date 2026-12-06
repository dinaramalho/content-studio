# Content Studio — Roadmap

Spec: [SPEC-meta.md](SPEC-meta.md). Marca `[x]` só quando estiver feito **e** conforme a spec.

> **Decisão (6 dez. 2026): primeiro a aplicação inteira, a ligação às redes sociais no fim.** Até lá a publicação é **manual**: a app prepara tudo (slides, legenda, hora) e quem publica no Instagram/Facebook é a pessoa, que depois marca como publicado e, se quiser, regista as métricas à mão. A ligação à Meta (login no browser, tokens encriptados, publicação e métricas automáticas) passa para as fases finais; o código já feito está no PR #2, que fica aberto até lá.

## Fase 1 — Fundação

- [x] Projeto Next.js (App Router) + Supabase
- [x] Auth (Supabase Auth, utilizador único, `ALLOWED_EMAILS`)
- [x] Tabelas do modelo de dados da spec — migração 0004 (`accounts`, `topics`, `publications`, `metric_snapshots`, `account_daily`, `paid_candidates`, `growth_log`, `lessons_log`); `contents` mantém o nome `content_items`
- [x] Estados do conteúdo: rascunho / em revisão / aprovado / agendado / publicado
- [x] Aprovação humana explícita obrigatória antes de agendar/publicar (`approved_at` + constraint `approval_required`)

## Fase 2 — Publicação manual

- [x] Modo de publicação `manual` (por omissão) vs `api`; o cron só publica e só recolhe métricas das publicações `api` (migração 0005, `PUBLISH_MODE`)
- [x] "Publicar à mão": descarregar os slides (ZIP ou um a um), copiar legenda + hashtags, abrir o Instagram/Facebook
- [x] "Marcar como publicado" por plataforma, com link do post opcional (e desfazer)
- [x] Agendar = lembrete: a hora fica no calendário e o estúdio avisa quando chega
- [ ] UTM nos links da legenda

## Fase 3 — Métricas manuais e painéis

- [x] Registar métricas à mão por checkpoint (24h / 48h / 7d / 30d): `views`, alcance, gostos, comentários, guardados, partilhas — campo vazio = "sem dados", nunca 0
- [x] Snapshots com campo `age` em `metric_snapshots` (`jsonb`)
- [ ] Painel por post
- [ ] Painel inicial: semana, próximos posts, por publicar, desempenho

## Fase 4 — Criação de conteúdo

- [x] Geração com Claude: texto, legenda, estrutura de carrossel
- [x] Templates visuais com a identidade da marca (slides JPEG 1080×1350)
- [ ] Banco de temas (`topics`: tema, pilar, estado, origem) — _tabela feita (0004); falta pilar e origem na interface_
- [ ] Semana de posts de uma vez, com a mistura 70/20/10 (valor / humor / produto) visível
- [ ] Revisão pedagógica (quem domina o instrumento) como passo do fluxo
- [ ] Templates adicionais (imagem única, citação, story, capa de reel)

## Fase 5 — Contexto, agente e prompts

- [ ] Fontes de contexto: texto, artigo por URL, PDF, regras fixas (ativar/desativar por pedido, biblioteca)
- [ ] Rever o rascunho a conversar com o agente (encurtar, mudar o tom)
- [ ] Biblioteca de prompts próprios

## Fase 6 — Calendário

- [ ] Slots semanais recorrentes (hora, dias)
- [ ] Agendar no próximo slot livre

## Fase 7 — Ciclo de aprendizagem

- [ ] Mediana dos últimos 30 dias (guardados + partilhas)
- [ ] Ranking de posts
- [ ] Growth log semanal
- [ ] Lessons log semanal
- [ ] Sugestões de ajuste às skills/prompts a partir dos logs

---

_A partir daqui: ligação às redes sociais (fases finais)._

## Fase 8 — Ligação à Meta

Código feito no **PR #2** (por testar com a Meta real): tokens encriptados em `accounts`, login no browser, verificação diária dos tokens, `content_publishing_limit`, Graph API v26.0.

- [x] App Meta criada (tipo Business)
- [ ] Facebook Login for Business (`/api/meta/login` → `/api/meta/callback`, `config_id` + `state`) — PR #2
- [ ] Guardar tokens encriptados no servidor (tabela `accounts`, AES-256-GCM) — PR #2
- [ ] Cron de verificação dos tokens (`debug_token`) + aviso para voltar a ligar a conta — PR #2
- [ ] Graph API na versão atual — PR #2 (v26.0)

## Fase 9 — Publicação e métricas automáticas

- [x] Imagem única / carrossel de imagens no Instagram (containers → carrossel → `media_publish`)
- [x] Fotos na Página de Facebook (fotos não publicadas → post com `attached_media`)
- [ ] Consultar `content_publishing_limit` antes de publicar — PR #2
- [ ] Carrosséis até 20 itens e com vídeo
- [ ] Reel (upload resumível via `rupload.facebook.com`)
- [ ] Verificar `status_code` até `FINISHED` em todos os tipos
- [ ] Media servida por URL assinado de curta duração (Supabase Storage)
- [ ] Métricas pela API nos checkpoints 24h / 48h / 7d / 30d, com `views` e as métricas por tipo da spec (FEED / REELS / STORY)
- [ ] Stories: recolha de 6 em 6 h nas primeiras 24 h (ou webhook `story_insights`)
- [ ] `account_daily`: alcance e seguidores por dia; painel por conta
- [ ] Insights da Página e dos posts do Facebook
- [ ] Respeitar rate limits e registar erros

## Fase 10 — Orgânico → pago

- [ ] Regra de candidatura às 48 h (configurável) → `paid_candidates`
- [ ] Decisão humana registada (promover / não promover)
- [ ] Promover reel / imagem única a partir do post existente (Marketing API)
- [ ] Verificar `boost_eligibility_info`; se não elegível (ex.: carrossel), criar anúncio novo com os mesmos criativos
- [ ] Permissões `ads_read` / `ads_management`

## Fase 11 — Comentário → DM

- [ ] Webhooks de comentários
- [ ] Regras "comenta PALAVRA e envio-te X" (opcional: só depois de seguir a conta)
- [ ] Envio de DMs (`instagram_manage_messages`)

## Fase 12 — Abrir a outros utilizadores (Advanced Access)

> Só quando houver decisão de abrir a app a terceiros. Até lá, poucas pessoas de confiança entram como **testers** da app na Meta (App roles) + `ALLOWED_EMAILS`, com Standard Access. Estimativa do lado da Meta: 2–6 semanas, com 1–2 recusas pelo caminho. Confirmar os requisitos atuais na documentação da Meta antes de começar.

**Pré-requisito:** login no browser (Fase 8) a funcionar para a conta própria e testado com 1–2 testers.

### Meta
- [ ] Verificação do negócio no portfólio empresarial (nome, morada, NIF e certidão a bater certo com o site) — pode correr em paralelo com o resto
- [ ] Confirmar se é exigida Access Verification (Tech Provider) para aceder a ativos de outros negócios
- [ ] Páginas públicas: política de privacidade, termos, instruções / callback de eliminação de dados
- [ ] Ícone, categoria e detalhes da app preenchidos
- [ ] App Review por permissão (só as necessárias): `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `business_management` (+ `instagram_manage_messages`, `ads_*` quando as Fases 10 e 11 existirem)
  - [ ] Descrição concreta do uso de cada permissão
  - [ ] Vídeo de ponta a ponta por permissão (login → escolher conta → usar a permissão)
  - [ ] Conta de teste para o revisor entrar na app
- [ ] App em modo Live

### App
- [ ] Registo de utilizadores e convites (hoje: registos desligados + `ALLOWED_EMAILS`)
- [ ] Limites de uso / planos e pagamentos (a geração com Claude tem custo por conteúdo)
- [ ] Crons preparados para volume de vários utilizadores (lotes, rate limits por conta)
- [ ] RGPD: contrato de tratamento de dados, eliminação a pedido (incluindo tokens em `accounts`), registo de atividade
- [ ] Apoio a clientes (contacto, estado das ligações, mensagens de erro claras)
