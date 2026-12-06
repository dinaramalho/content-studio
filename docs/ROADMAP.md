# Content Studio — Roadmap

Spec: [SPEC-meta.md](SPEC-meta.md). Marca `[x]` só quando estiver feito **e** conforme a spec.

> **Ponto de partida (dez. 2026).** O repositório já tem uma primeira versão a funcionar (ver `README.md`): estúdio com geração pelo Claude, revisão, publicação de carrosséis de imagens no Instagram e no Facebook, cron de publicação e de métricas, aprendizagens. Algumas decisões dessa versão **divergem da spec** e estão assinaladas com _↔ diverge_ nas fases abaixo.

## Fase 1 — Fundação

- [x] Projeto Next.js (App Router) + Supabase
- [x] Auth (Supabase Auth, utilizador único, `ALLOWED_EMAILS`)
- [x] Tabelas do modelo de dados da spec — migração 0004 (`accounts`, `topics`, `publications`, `metric_snapshots`, `account_daily`, `paid_candidates`, `growth_log`, `lessons_log`); `contents` mantém o nome `content_items`
- [x] App Meta criada (tipo Business)
- [ ] Facebook Login for Business — _↔ diverge: hoje usa token de utilizador de sistema sem expiração, em variável de ambiente_
- [x] Guardar tokens encriptados no servidor (tabela `accounts`, AES-256-GCM) — por agora importados do token de utilizador de sistema em **Marca → Ligar contas**
- [x] Cron de verificação dos tokens (`debug_token`, `/api/cron/tokens`) + aviso no estúdio para voltar a ligar a conta
- [x] `META_GRAPH_VERSION` → v26.0 (última com changelog publicado em dez. 2026; a v27.0 aparece na doc mas sem changelog — rever quando sair)

## Fase 2 — Publicação Instagram

- [x] Imagem única / carrossel de imagens (containers → carrossel → `media_publish`)
- [ ] Carrosséis até 20 itens e com vídeo
- [ ] Reel (upload resumível via `rupload.facebook.com`)
- [ ] Verificar `status_code` até `FINISHED` em todos os tipos
- [x] Consultar `content_publishing_limit` antes de publicar
- [ ] Media servida por URL assinado de curta duração (Supabase Storage)
- [x] Estados do conteúdo: rascunho / em revisão / aprovado / agendado / publicado (0004)
- [x] Aprovação humana explícita obrigatória antes de agendar/publicar (`approved_at` + constraint `approval_required`)
- [ ] UTM em todos os links publicados

## Fase 3 — Métricas

- [x] Snapshots em 24h / 48h / 7d / 30d com campo `age` (`metric_snapshots`)
- [ ] Usar `views` e as métricas por tipo da spec (FEED / REELS / STORY)
- [x] Guardar "sem dados" em vez de 0 quando a API devolve vazio
- [ ] Stories: recolha de 6 em 6 h nas primeiras 24 h (ou webhook `story_insights`)
- [ ] `account_daily`: alcance e seguidores por dia
- [ ] Respeitar rate limits e registar erros
- [ ] Painel por post
- [ ] Painel por conta

## Fase 4 — Criação de conteúdo

- [ ] Banco de temas (`topics`: tema, pilar, estado, origem) — _tabela feita (0004); falta pilar e origem na interface_
- [x] Geração com Claude: texto, legenda, estrutura de carrossel
- [ ] Mistura 70/20/10 (valor / humor / produto) visível no planeamento semanal
- [ ] Revisão pedagógica (quem domina o instrumento) como passo do fluxo
- [x] Templates visuais com a identidade da marca (slides JPEG 1080×1350)
- [ ] Templates adicionais (fotos, citações, capa de reel, story)

## Fase 5 — Ciclo de aprendizagem

- [ ] Mediana dos últimos 30 dias (guardados + partilhas)
- [ ] Ranking de posts
- [ ] Growth log semanal
- [ ] Lessons log semanal
- [ ] Sugestões de ajuste às skills/prompts a partir dos logs

## Fase 6 — Orgânico → pago

- [ ] Regra de candidatura às 48 h (configurável) → `paid_candidates`
- [ ] Decisão humana registada (promover / não promover)
- [ ] Promover reel / imagem única a partir do post existente (Marketing API)
- [ ] Verificar `boost_eligibility_info`; se não elegível (ex.: carrossel), criar anúncio novo com os mesmos criativos
- [ ] Permissões `ads_read` / `ads_management`

## Fase 7 — Página de Facebook

- [x] Publicação de fotos na Página (fotos não publicadas → post com `attached_media`)
- [ ] Insights da Página e dos posts

## Fase 8 — Comentário → DM

- [ ] Webhooks de comentários
- [ ] Regras "comenta PALAVRA e envio-te X" (opcional: só depois de seguir a conta)
- [ ] Envio de DMs (`instagram_manage_messages`)
