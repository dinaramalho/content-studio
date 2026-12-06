# Recon map: Blotato (web)

Âmbito: **tudo** o que aparece na barra lateral do "Content Studio" do Blotato (Calendar, Posts, Post editor/AI Agent, Remix, Videos, Analytics, Inbox, DM automations, Accounts, Tools, Settings). Fica de fora o "Developer Platform" (API/MCP para terceiros).
Para quem: **uso interno**, ou seja, a Piano Passion Academy no lugar da subscrição do Blotato. Só Instagram e Facebook, via Meta Graph API direta (ver `CLAUDE.md` e `docs/SPEC-meta.md`).
Data: 2026-12-06

> Inclui tokens de design medidos no site, a estrutura dos prompts e os campos dos templates. Os textos integrais dos prompts e o código JS do Blotato **não** foram copiados: o conteúdo é protegido e escrevemos versões próprias com a mesma estrutura. Os [termos](https://blotato.com/terms-of-service) não proíbem construir um produto concorrente.
>
> Limitação: a conta não tem redes sociais ligadas. Os estados "preenchido" (posts publicados, inbox com mensagens, editor de fluxo de DM) vêm do centro de ajuda público, não da app.

## Fontes

| # | fonte | URL | notas |
| --- | --- | --- | --- |
| 1 | conta da utilizadora | https://my.blotato.com | todos os ecrãs em estado vazio; plano de teste gratuito |
| 2 | ajuda: primeiros 5 posts | https://help.blotato.com/web-app-getting-started/posts | fluxo completo rascunho → agendar → verificar |
| 3 | ajuda: Context | https://help.blotato.com/web-app-getting-started/sources | 8 tipos de fonte, biblioteca de Sources |
| 4 | ajuda: DM Automations | https://help.blotato.com/web-app-features/dm-automations | gatilhos, keywords, gates, follow-up |
| 5 | ajuda: Analytics | https://help.blotato.com/web-app-features/analytics | checkpoints por plano, "pending" ≠ 0 |
| 6 | ajuda: Inbox | https://help.blotato.com/web-app-features/inbox | só IG/FB, sem histórico, retenção de 45 dias |
| 7 | ajuda: Content Calendar | https://help.blotato.com/web-app-features/content-calendar | slots recorrentes, hora local |
| 8 | preços | https://www.blotato.com/pricing | Solo $29/mês: 5 contas, 200 posts em fila, DMs em 2 contas |
| 9 | termos | https://blotato.com/terms-of-service | sem cláusula anti-concorrência |

## Ciclo central

Escrever um post com um agente de IA a partir de contexto (notas, artigo, vídeo), anexar media, escolher contas e hora, e o Blotato publica e depois mede.

## Ecrãs

| ID | ecrã | rota / acesso | propósito | componentes-chave | estados vistos |
| --- | --- | --- | --- | --- | --- |
| S01 | Calendar | `/calendar` | semana com posts agendados + horário semanal de slots | navegação de semana, colunas por dia, "New post", lista "Weekly posting schedule", modal **Create slot** (hora, dias, contas) | vazio, modal |
| S02 | Posts | `/posts` | lista de posts por estado | filtro de plataforma, janela temporal (7 dias…), separadores All/Scheduled/Published/Failed, contadores | vazio |
| S03 | Post editor (início) | `/agent` | prompt "o que vamos fazer hoje" | caixa de prompt, atalhos Blank / Single / Week of Posts / Visual Post, seletor de marca, lista de Context na barra lateral | vazio |
| S04 | Post editor: rascunhos | `/agent` | grelha de cartões de rascunho + chat do agente | cartão de rascunho (título, corpo, Photo/Video, contagem de caracteres, menu ⋯), "New draft", painel Chat/Schedule | 1 rascunho, a gerar ("Learning your brand voice…") |
| S05 | Editor de rascunho | `/agent` (cartão → Edit) | editar título e corpo | título, contador de caracteres, tipo (Text Post), Photo/Video, breadcrumb Drafts / título | preenchido |
| S06 | Painel Schedule | painel direito de S04/S05 | escolher contas, hora e publicar | estado DRAFT "Not scheduled yet", Add new account, Webhook, Options, Publish time (Now / Pick a time / Next free slot), botão final com nº de contas | sem contas |
| S07 | Remix (antigo) | `/remix` | gerar até 5 posts por plataforma a partir de fonte | checkboxes de plataforma + contagem, separadores por post, Generate Post, Schedule, Clone, Prompts, seletor de modelo (ChatGPT…), References | vazio |
| S08 | Modal "Select a source" | `/remix` ou + Context | adicionar contexto | separadores Text/Article/YouTube/TikTok/Perplexity/Audio/PDF/Rule, "Save Source?", Advanced settings (instruções personalizadas) | vazio |
| S09 | Videos: templates | `/videos/new` | galeria de cerca de 40 templates de vídeo/carrossel/infografia | cartões com pré-visualização e contadores, "Create Everything with AI Agent" | preenchido |
| S10 | Editor de template | `/videos/new` → cartão | gerar vídeo/carrossel a partir de template | pré-visualização à esquerda (9:16), Prompt, toggle "Use brand kit", Generate Video, opções avançadas (ver abaixo), Save as Draft, Auto-render | vazio, avançado aberto |
| S11 | Analytics | `/analytics` | KPIs + top posts + por plataforma | intervalo 7d/30d/All, 8 cartões KPI (vs. período anterior), Top posts com métrica, gráfico por plataforma, Latest posts, Failed posts, resumo de DM automations | vazio |
| S12 | Inbox | `/inbox` | comentários e DMs de IG/FB | separadores Posts/Chats, lista à esquerda, fio à direita, caixa de resposta | vazio |
| S13 | DM automations (lista) | `/dm-automations` | lista de fluxos | contadores (automações, runs 24 h, falhadas), tabela (Account, Runs 24h, Success, Failed, Last run, State), New automation | vazio |
| S14 | Novo fluxo / editor de fluxo | modal + página do fluxo | configurar automação | modal (conta fixa, nome); editor: cartão "When someone…" (Comments / DM, post específico ou qualquer), keywords, mensagem (640 caracteres) + até 3 botões, opening DM, follow gate, email gate, public reply, webhook, follow-up, Edit → Save and Publish | modal visto; editor via ajuda |
| S15 | Accounts | `/accounts` | contas ligadas | Connect account, convite de cliente (plano Team), tabela (Account, Account ID, Page ID, Connected, Status), aviso de "aquecer" contas | vazio |
| S16 | Modal Connect account | S15 | escolher plataforma → OAuth | 12 plataformas, notas "antes de ligar" | aberto |
| S17 | Inspiration | `/inspiration` | feed de posts virais para "Remix" | filtros (ordenar, media, gostos, comentários, partilhas, seguidores, excluir palavras, criador), Shuffle, cartões com métricas + Remix | preenchido |
| S18 | Prompts | `/prompts` | biblioteca de prompts de escrita | tabela (Title, Description, Content, Type), pesquisa, New Prompt, Duplicate, Delete | preenchido (prompts do sistema) |
| S19 | Viral AI Coach | `/labs/viral-coach` | analisar um vídeo e dar dicas | upload (máx. 100 MB) | vazio |
| S20 | Settings › My Brand | `/settings/brand` | kit de marca usado na geração | marca principal, língua, nome, site, produtos, cliente ideal, localização, temas, imagens da marca (10 MB), documentos (25 MB) | preenchido |
| S21 | Settings › Profile | `/settings/profile` | nome, email, língua por defeito, "disable markdown", reset | formulário | preenchido |
| S22 | Settings › API | `/settings/api` | chave de API | não aberto | — |
| S23 | Settings › Billing | `/settings/billing` | plano/créditos | não aberto (dados de pagamento) | — |
| S24 | Overview (modo Developer Platform) | `/overview` | painel inicial | faixa "This week" com 7 dias e contagem, "Upcoming posts", "DM automations", "Performance by platform" com seletor de métrica | vazio |
| S25 | Logs (modo Developer Platform) | `/logs` | registo de ações | filtros de tipo (All/Posts/Videos/Media/Accounts/DM) e estado (All/Processing/Failed/Success) | vazio |
| S18b | Modal New prompt | S18 → New Prompt | criar prompt | Title, Description, Type (Text), Prompt (com `{source}`), Create | aberto |

Notas de navegação: há dois **modos** (Content Studio e Developer Platform) com barras laterais diferentes. O Developer Platform acrescenta Overview e Logs. O Remix (S07) tem seletor de modelo: ChatGPT, Claude Sonnet 4.6, gpt-4.1, o4-mini, o3, gpt-4o. No painel Schedule (S06), escolher o destino Webhook abre "Options › Webhook URLs". O menu ⋯ do cartão de rascunho tem "Delete post", com confirmação "cannot be undone".

## Fluxos

```
F01 Criar e agendar um post com o agente
    S03 prompt -> S04 cartão de rascunho -> S05 editar/anexar media -> S06 contas + hora -> botão final -> S01/S02 verificar
    happy path clicks: ~7 (prompt, Enter, Edit, Photo/Video+Upload, Schedule, conta, Pick a time, Schedule)
    edge: sem contas ligadas; legenda acima do limite numa das plataformas; geração falha;
          upload bloqueado pelo browser; post "submitted" mas falha na plataforma; rascunhos só existem neste browser

F02 Semana de posts
    S03 "Week of Posts" -> S04 vários cartões -> S06 "Next free slot time" para cada um -> S01
    edge: não há slots recorrentes definidos; slots cheios

F03 Definir o horário semanal
    S01 Add slot -> modal (hora, dias, contas) -> Create
    happy path clicks: 4
    edge: fuso horário (usa a hora do computador); slot sem contas

F04 Usar contexto
    S03/S04 + Context -> S08 escolher tipo -> Add -> esperar extração -> ativar checkbox -> prompt
    edge: YouTube/TikTok sem legendas em inglês; artigo com paywall; extração falha mas checkbox ativa

F05 Remix de post viral
    S17 filtrar -> Remix -> S07 com fonte -> Generate -> Schedule

F06 Ligar conta
    S15 Connect account -> S16 plataforma -> OAuth da plataforma -> volta a S15 (status)
    edge: Facebook "connect all pages" (evitar); conta ligada antes de nova permissão → religar

F07 Automação de DM por comentário
    S13 New automation -> S14 modal (conta, nome) -> editor: gatilho Comments + post + keyword -> mensagem + botão
        -> (opcional) opening DM / follow gate / email gate / public reply / webhook / follow-up -> Save and Publish
    edge: post publicado fora da ferramenta (não aparece no picker); post de colaborador; botões não aparecem no desktop;
          janela de 24 h; tap expira aos 30 dias; respostas a comentários não disparam

F08 Responder no Inbox
    S12 Posts|Chats -> escolher item -> ler fio -> responder
    edge: sem histórico antes da ligação; retenção de 45 dias; contas antigas sem permissões

F09 Ver desempenho
    S11 intervalo -> KPIs -> Top posts por métrica -> por plataforma
    edge: "pending" (ainda sem snapshot) ≠ 0; só posts publicados pela ferramenta

F10 Gerar vídeo/carrossel a partir de template
    S09 escolher template -> S10 gerar -> "Create post" -> rascunho em S07/S04
```

## Componentes

| componente | variantes | estados | usado em |
| --- | --- | --- | --- |
| Barra lateral | expandida, recolhida, submenu (Tools) | ativo, hover | todos |
| Botão | primário (cheio), secundário (contorno), ghost, perigo (ícone de lixo) | default, hover, disabled, loading | todos |
| Caixa de prompt | inicial (centro), ancorada (rodapé do chat) | vazio, a escrever, a enviar | S03, S04 |
| Chip de atalho | Blank / Single / Week / Visual | default, hover | S03 |
| Cartão de rascunho | — | selecionado, a gerar, com media | S04 |
| Painel lateral com separadores | Chat / Schedule | — | S04–S06 |
| Seletor de contas/destinos | conta, página, webhook | selecionado, já agendado (bloqueado), sem contas | S06, S01 modal |
| Seletor de hora de publicação | Now / Pick a time / Next free slot | — | S06 |
| Grelha semanal | 7 colunas | vazio ("Nothing scheduled"), com posts, hoje destacado | S01 |
| Separadores segmentados | All/Scheduled/Published/Failed; Posts/Chats; 7d/30d/All | ativo | S02, S11, S12 |
| Cartão KPI | número + variação vs. período anterior + sparkline | vazio ("–"), preenchido | S11 |
| Tabela | ordenável, com ações por linha | vazio, preenchido | S13, S15, S18 |
| Modal | formulário, seletor de plataforma, seletor de fonte | aberto, a submeter, erro | S01, S08, S14, S16 |
| Dropzone de upload | imagens, documentos, vídeo | vazio, a carregar, erro de tamanho | S05, S19, S20 |
| Badge | estado (DRAFT, PRIMARY, TEXT, NEW/TRENDING) | — | vários |
| Painel de aviso | informativo, alerta | — | S14, S15 |
| Estado vazio | com CTA, sem CTA | — | S02, S11, S12, S13, S15 |
| Toast/chat de suporte | — | — | global (Intercom; **não** replicar) |

## Editor de vídeo (S26, S27)

Visto em 2026-12-06 num rascunho criado pela utilizadora ("AI Video", 15 s, 9:16, Piano Passion Academy). Não se gerou nem exportou nada.

| ID | ecrã | rota | propósito | componentes-chave | estados vistos |
| --- | --- | --- | --- | --- | --- |
| S26 | My Videos | `/videos` | lista de projetos de vídeo | grelha de cartões (miniatura ou "DRAFT", nome, "Created … ago"), lápis (renomear em modal), lixo, Prev/Next, "Create New Video" → S09 | 1 rascunho |
| S27 | Video editor | `/videos/{uuid}` | editar o vídeo numa timeline | barra de ferramentas vertical, painel de propriedades à esquerda, pré-visualização ao centro, timeline em baixo, barra de topo | rascunho com media por gerar |

**Barra de topo:** título "Video editor" + badge de proporção (9:16); ⚙ Video settings (zoom da timeline, nº de pistas 5/8 com +/−, proporção 16:9 · 9:16 · 4:5 · 1:1, "Reset timeline"); 🕘 Export history ("os vídeos e conjuntos de imagens exportados aparecem aqui"); "Remove N drafts" (apaga os clips de media ainda por gerar); "Review draft" (salta para o próximo clip por gerar); seletor de saída **Video | Slideshow**; **Export** (desativado enquanto houver rascunhos).

**Ferramentas (painel esquerdo "Add …"):**

| ferramenta | o que faz |
| --- | --- |
| Text | 12 estilos predefinidos com pré-visualização: Basic, Solid, Hormozi, Clean, Background Red/Green/Purple, Modern Title, Impact Statement, Gradient Pop, Highlight Box |
| Caption | colar o guião → "Generate Captions" (legendas temporizadas) |
| Image | separadores Search (banco de imagens livres), Upload, **Generate** (modelo + prompt + custo em créditos) |
| Shapes | Rectangle, Circle |
| Video | Search (banco de vídeos livres), Upload, **Generate** (modelo, prompt, proporção 16:9/9:16, duração 4/6/8 s, resolução 720p/1080p, custo em créditos) |
| Audio | Upload de ficheiro de áudio |

Modelos de imagem: flux-schnell/dev/1.1-pro/1.1-pro-ultra, recraft-v3, ideogram-v2, luma/photon, gpt-image-1/2, nano-banana (+edit, 2, pro), seedream v4.5 (+edit). Modelos de vídeo: mochi-v1, gemini-omni-flash (text/image-to-video), h3-max, flux-3-max.

**Timeline:** régua em segundos, cabeça de leitura, play, "voltar ao início", tempo atual/total (00:00.00 / 00:15.15), zoom com slider e %, pistas arrastáveis (⋮⋮). Clips por tipo: `group`, `circle`, `draft` (media IA por gerar), texto e imagem. Barra de ferramentas da timeline: desfazer, refazer, cortar (split), duplicar, alinhar/distribuir, apagar. Os clips selecionados têm alças de trim.

**Painel de propriedades (ao selecionar um clip):**
- Comum: Clip name; Size & position (Width, Height em %, X, Y; ações de layout: preencher, esticar horizontal/vertical, centrar, distribuir).
- **Group:** separadores Layers (árvore de camadas: group › text, rectangle, group…; "Add overlay to the group"; remover do grupo), Layout (Direction vertical/horizontal, Content distribution, Item alignment, Wrapping, Gap, Padding, Background color) e Keyframes.
- **Text:** pré-visualização do estilo, Text content; Style (Font family p. ex. Playfair Display, Font weight, Fixed font size, Line height, Opacity, Margin, Padding, Letter case, alinhamento Left/Center/Right, Text color, Highlight); Motion (Enter e Exit: None, Fade, Slide, Scale, Bounce, Flip, Zoom, Slide, Snap, Glitch, Swipe, Float); Keyframes. "‹ Parent" volta ao grupo.
- **AI image (draft):** variantes ("Variant 1 of 1" ‹ ›), estado Draft, modelo, prompt, custo, proporção (16:9, 1:1, 9:16, 4:5, 5:4), Generate.
- **Keyframes:** "Playhead: 0.00s / 3.00s (frame 0)"; propriedades animáveis Opacity, X Position, Y Position, Width, Height, Rotation, Scale, Gap; "+" cria keyframe na posição da cabeça.

Modelo implícito: um projeto = composição (proporção, duração, pistas) com clips em pistas (início, duração), clips que podem ser grupos com layout flex, camadas aninhadas, animações de entrada/saída e keyframes por propriedade. A media IA começa como "draft" (prompt guardado) e só é gerada a pedido, com variantes. O mesmo projeto exporta como **vídeo** ou como **slideshow** (conjunto de imagens, ou seja, carrossel).

```
F11 Editar e exportar um vídeo
    S09 template ou agente -> S26 projeto -> S27 editar texto/media/timing -> Review draft -> Generate por clip -> Export (Video | Slideshow) -> Export history -> rascunho de post
    edge: clips por gerar bloqueiam Export; créditos insuficientes; proporção mudada a meio
```

## Teste de criação de conteúdo (2026-12-06)

Criei conteúdo de teste na conta, sem publicar nem agendar. Ficaram lá um post de texto, um projeto de vídeo e um rascunho no Remix.

| teste | como | resultado |
| --- | --- | --- |
| Post de texto (Facebook) | Post editor › Chat: "cria um novo post de texto…" | ~20 s; novo cartão "Postura ao Piano" (607 caracteres) em PT-PT; o agente explica o ângulo escolhido. Os rascunhos existentes não foram tocados |
| Carrossel pelo agente | Post editor › Chat: "carrossel de 6 slides…" | **O agente não faz carrosséis.** Responde com um link para `/videos/new` › "Instagram Carousel Slideshow" |
| Carrossel pelo template | `/videos/new` › Instagram Carousel Slideshow › prompt + "Use brand kit" › Generate | Ecrã de progresso "Generating script" → "Generating AI Image n/6" (~2 min) → abre o editor de vídeo em **4:5**, 30 s, com 6 clips de imagem de 5 s. Barra de topo passa a ter **Export · Download · Create post** |
| Qualidade dos slides | zoom às imagens | O **texto vem desenhado dentro da imagem pela IA** (escrito à mão num caderno, legenda numa etiqueta). Não há camada de texto editável. O slide 2 saiu em **inglês** ("SOLUTION: UNDERSTAND THE STAFF") apesar do pedido em PT, e contradiz o erro que devia corrigir. Não há forma de corrigir uma palavra sem voltar a gerar a imagem |
| Créditos | aviso "Low credits" | Um carrossel de 6 imagens **gastou todos os créditos de IA do teste gratuito** ("Only 0 AI credits remaining") |
| Do carrossel ao post | Video › Slideshow › Create post | Vai para o **Remix antigo** (`/remix`), separador Instagram, com as 6 imagens anexadas e a **legenda vazia** (0/2200). O carrossel não traz legenda, hashtags nem CTA; é preciso escrever ou gerar à parte |

Conclusões para o Content Studio. São pontos onde o clone pode ser melhor; alimentam o `/replica-entrepreneur`:

1. **Um só fluxo para texto e carrossel.** No Blotato o post de texto vive no agente e o carrossel no editor de vídeo, e a ponte entre os dois cai num ecrã antigo. No Content Studio, carrossel, legenda, hashtags e CTA saem juntos do mesmo pedido, como já acontece hoje.
2. **Texto dos slides como camada editável**, com as fontes e cores da marca, por cima de uma imagem (foto própria ou IA sem texto). O template atual de slides JPEG do Content Studio já faz isto. Nunca pedir à IA de imagem para escrever texto.
3. **Língua garantida:** o texto dos slides sai do Claude (PT-PT), não do modelo de imagem.
4. **Revisão pedagógica antes de gerar imagens:** o guião (texto dos slides) é aprovado primeiro e as imagens são geradas depois. Assim se evita gastar créditos em slides errados como o slide 2.
5. **Custo visível antes de gerar** (o Blotato só avisa depois de esgotar).

## Tokens de design (medidos com getComputedStyle)

Estilo: interface clara e neutra em Tailwind + Mantine, fontes do sistema, quase sem sombras, com divisórias finas cinzentas e um único acento violeta.

| token | valor medido | uso |
| --- | --- | --- |
| texto principal | `#030712` (gray-950) | títulos, corpo |
| texto secundário | `#4B5563` (gray-600), `#6B7280` (gray-500) | subtítulos, metadados, "0 posts" |
| borda / divisória | `#E5E7EB` (gray-200) | colunas do calendário, cartões, tabelas |
| fundo de superfície | `#F9FAFB` (gray-50), `#F3F4F6` (gray-100) | barra lateral, cabeçalho das colunas, item ativo |
| fundo da página | `#FFFFFF` | |
| acento primário | `#7C3AED` (violet-600); texto `#6D28D9` (violet-700) | "Add slot", "New automation", badge "Today", contorno do rascunho selecionado |
| link / info | `#2563EB` (blue-600), fundo `#EFF6FF` | "Developer Platform", links |
| perigo | `#B91C1C` (red-700), fundo vermelho a 10% | lixo, "Delete" |
| badge TEXT | magenta `#CC5DE8` em fundo claro | tipo de prompt |
| botão de template | rosa (`Generate Video`) | S10 |
| fonte | `-apple-system, system-ui, Segoe UI, Roboto, Helvetica, Arial` | tudo |
| escala tipográfica | 30px/600 (H1, p. ex. "Calendar"); 16px/400 corpo; 14px/500 botões e navegação; 12px/500–600 rótulos; 11px/700 maiúsculas com espaçamento (cabeçalhos de secção "STUDIO", "TOP POSTS") | |
| raios | 8px (botões, inputs, cartões); 12px (cartões grandes/modais); 9999px (badges, chips) | |
| sombras | quase nenhuma; só modais e popovers: `0 5px 40px rgba(9,14,21,.16)` | |
| barra lateral | cerca de 250px, recolhível; item ativo com fundo cinza-azulado e ícone + texto a 14px | |
| botões | primário cheio violeta com texto branco e altura ~32px; secundário branco com borda gray-200 ("New post", "Today"); ghost só texto | |

O Content Studio tem identidade própria (Piano Passion Academy). Estes tokens servem de referência de densidade e hierarquia, não de paleta a reproduzir.

## Estrutura dos prompts (S18)

São 25 prompts do sistema, todos do tipo `TEXT`. Variam entre 1,4 mil e 42 mil caracteres e seguem a **mesma estrutura de 5 secções**:

1. `# CONTEXT`: inferir o tema a partir das fontes fornecidas.
2. `# WRITING STYLE`: injeta `<writing_style>` (voz da marca) e `<guidelines>`.
3. `# PLANNING`: o modelo planeia antes de escrever.
4. `# OUTPUT`: o formato exato da saída.
5. `# INPUT`: a fonte, com a variável `{source}`.

Catálogo por função (títulos do Blotato):
- **Formatos de post:** 3 Limiting Beliefs, 3 Listicles, 3 Surprising Misconceptions, 3 Tips, 5 Engaging Questions, 5 Lessons Learned, Misconception vs Reality, X Days Ago Transformation, Structured bullet points.
- **Frameworks de copy:** Problem-Agitate-Solve (PAS), Hormozi $100M Offer.
- **Por plataforma:** Instagram, Facebook, LinkedIn e Twitter (default).
- **Vídeo:** Brainstorm TikTok/IG Video Hooks, TikTok Video Script, YouTube Video Script, YouTube Description & Timestamps.
- **Transformação de fonte:** Summarize, Extract Wisdom, Template From Existing Post.
- **Longo:** Write Essay, Write Micro Essay, SEO-Optimized Article Outline.

O que interessa para o Content Studio é escrever os **nossos** prompts com esta estrutura de 5 secções, em PT, focados no ensino de piano. O ponto de partida é: Instagram (default), Facebook (default), 3 Tips, 3 Misconceptions, 5 Questions, PAS e Hooks de Reels.

## Campos de um template de carrossel (S10, "Tutorial Carousel")

`prompt`, `use_brand_kit`, `font`, `main_title` (≤50 caracteres), `author_name`, `cta_button_text`, `content_items[]`, `background_color`, `border_color`, `text_color`, `cta_title` (≤80 caracteres), `cta_action_buttons[]`, `profile_name`, `profile_title`, `profile_description`, `profile_cta`, `profile_image`, `aspect_ratio`. Ações: Generate, Save as Draft, Auto-render.

Este é o modelo a seguir nos templates de slides do Content Studio: um esquema de campos por template, preenchido pela IA e editável à mão.

## Modelo de dados inferido

```
Brand          id, name, language, website, offer, ideal_customer, location, topics, is_primary,
               visuals[] (imagens), documents[]
               evidence: S20   confidence: high

SocialAccount  id, brand_id?, platform (instagram|facebook|…), external_account_id, page_id,
               connected_at, status, scopes
               evidence: S15 colunas, S16   confidence: high

ContextSource  id, type (text|article|youtube|tiktok|perplexity|audio|pdf|rule), input (url|texto|ficheiro),
               extracted_text, status (loading|ready|failed), enabled, saved (bool), name, custom_instructions
               evidence: S08, ajuda Context   confidence: high

Draft          id, title, body, post_type (text|media), media[], char_count, session_id, created_by (agent|manual)
               evidence: S04, S05   confidence: high (rascunhos ficam no browser — no clone devem ir para a BD)

AgentMessage   id, session_id, role, content, draft_ids[]
               evidence: S04 chat   confidence: medium

Post           id, draft_id, account_id, page_id, caption, media[], publish_mode (now|at|next_slot),
               scheduled_at, status (scheduled|publishing|published|failed), external_post_id, error,
               ai_label (bool)
               evidence: S02 separadores, S06, ajuda "Publish or Schedule"   confidence: high

ScheduleSlot   id, time_local, weekdays[], account_ids[]
               evidence: S01 modal Create slot   confidence: high

MetricSnapshot id, post_id, taken_at, metrics (jsonb: views, likes, comments, …)   [ver regra: views, vazio ≠ 0]
               evidence: S11, ajuda Analytics (checkpoints)   confidence: high

Prompt         id, title, description, content, type (text|…), is_system
               evidence: S18   confidence: high

DmAutomation   id, account_id (fixo), name, state (draft|published|paused),
               triggers {comment: {scope: any|post, post_id}, dm: bool}, keywords[],
               message {text ≤640, buttons[≤3]{label ≤20, url}},
               opening_dm?, follow_gate?, email_gate?, public_reply?, webhook_url?, follow_up {delay, text}?
               evidence: S13, S14, ajuda DM   confidence: high

DmRun          id, automation_id, contact_id, trigger_event_id, step, status (running|done|failed|expired), started_at
               evidence: colunas Runs 24h/Success/Failed/Last run   confidence: medium

Contact        id, account_id, platform_user_id, username, email?, follows?   confidence: medium (email gate, follow gate)

InboxThread    id, account_id, kind (post_comments|dm), external_id, last_activity_at
InboxMessage   id, thread_id, author, text, created_at, is_reply   retenção 45 dias
               evidence: S12, ajuda Inbox   confidence: medium

InspirationPost  (feed externo de posts virais)   → skip
VideoTemplate / VideoJob   (geração de vídeo por créditos)   confidence: guess
```

Relações: Brand 1-n SocialAccount · Brand 1-n ContextSource · Draft 1-n Post (um por conta) · SocialAccount 1-n Post · Post 1-n MetricSnapshot · SocialAccount 1-n DmAutomation · DmAutomation 1-n DmRun · Contact 1-n DmRun · SocialAccount 1-n InboxThread 1-n InboxMessage · ScheduleSlot n-n SocialAccount.

## Relação com o que o Content Studio já tem

O Content Studio já cobre parte do ciclo central (ver `docs/ROADMAP.md`): geração com Claude, revisão em três painéis, carrosséis IG/FB, cron de publicação e métricas, aprendizagens. As maiores lacunas face ao Blotato são estas:

- calendário com slots recorrentes;
- contexto multi-fonte;
- Inbox;
- DM automations;
- painel de analytics com KPIs.

O Content Studio **já é melhor** num ponto: aprovação humana obrigatória. O Blotato publica sem passo de aprovação.

## Matriz de funcionalidades

Ver `features.csv`. Must: 17, should: 27, could: 18, skip: 8.

## Fora de âmbito (não pode ou não deve ser clonado)

- **Feed de Inspiration**: é conteúdo de terceiros (posts do X) que o Blotato recolhe. Não é nosso para reproduzir.
- **Biblioteca de prompts e templates de vídeo do Blotato**: são material deles. Escrevemos os nossos.
- **Créditos de IA, ElevenLabs e geradores de vídeo/avatar**: são parcerias e revenda. Se fizer falta, liga-se a API diretamente com conta própria.
- **Outras 10 plataformas** (X, LinkedIn, TikTok, YouTube, Threads, Pinterest, Bluesky, Slack, Discord, Google Business): fora do âmbito de uso interno, só IG e FB.
- **Developer Platform** (API/MCP, nós de n8n/Make): o `CLAUDE.md` proíbe n8n e schedulers de terceiros.
- **Convites de cliente e planos Team/Agency**: só fazem sentido para um SaaS multi-cliente.

## Tamanho

Ecrãs 28 (24 vistos), fluxos 11, entidades 15.

Partes difíceis:
1. **DM automations**: webhooks da Meta, janela de 24 h, private replies, botões postback, follow gate, máquina de estados por contacto, App Review para `instagram_manage_messages` e `pages_messaging`.
2. **Inbox em tempo real**: webhooks de comentários e mensagens, retenção.
3. **Publicação fiável**: containers, `status_code`, `content_publishing_limit`, Reels resumíveis, slots recorrentes e fusos horários.
4. **Extração de contexto**: transcrição de YouTube, áudio, PDF, artigo.
5. **Analytics com checkpoints**: `views`, "sem dados" ≠ 0.

Tamanho: **L** (um trimestre) para tudo o que é `must` e `should`. Só o ciclo central (sem Inbox e DMs) fica em **M**.
