# Content Studio

A tua plataforma para **criar conteúdos com o Claude, revê-los, decidir se vão para orgânico, pago ou ambos, publicar no Instagram/Facebook e medir**. Uma conta, várias marcas.

Stack: Next.js 16 (App Router) · Supabase (Postgres, Auth, Storage, Cron) · Anthropic API · Meta Graph API · Vercel.

```
Ideia + intenção (orgânico | pago) ──► Claude gera com as skills certas (gancho, slides, legenda, hashtags, canal sugerido)
      ──► Slides renderizados em JPEG 1080×1350 com as cores da marca
      ──► Revisão: editar · pedir alterações ao Claude · rejeitar (vira aprendizagem)
      ──► Decidir canal: 🟢 orgânico · 🟠 pago · 🔵 ambos
      ──► Agendar / publicar agora (Instagram + Facebook)       ◄── Supabase Cron, a cada 5 min
      ──► Métricas ~24 h depois · candidatos a boost            ◄── Supabase Cron, de hora a hora
```

## Fases

| Fase | Estado |
|---|---|
| 1. Estúdio, revisão, calendário, publicação orgânica | ✅ este repositório |
| 2. Mais templates de slides (fotos, citações, vídeo/Reels) | por fazer |
| 3. Botão "Promover": cria campanha Meta **em pausa** a partir de um conteúdo | por fazer |
| 4. Ciclo semanal: o Claude analisa resultados e escreve aprendizagens | parcial (métricas e candidatos a boost já existem) |
| 5. Comentário→DM, TikTok, YouTube | por fazer |

---

## Configuração (≈30 min)

### 1. Supabase
1. Cria um projeto em [supabase.com](https://supabase.com) (região UE).
2. **SQL Editor** → cola e corre, por ordem, `supabase/migrations/0001_init.sql`, `0002_skills.sql`, `0003_grants.sql` e `0004_replica.sql`.
3. **Authentication → Users → Add user**: cria o teu utilizador (email + palavra-passe).
4. **Authentication → Sign In / Providers**: desliga *Allow new users to sign up*.
5. **Project Settings → API**: copia o URL, a *publishable key* e a *secret key*.

### 2. Meta (Instagram + Facebook)
A conta de Instagram tem de ser **profissional** e estar **ligada a uma Página de Facebook**.

1. Em [developers.facebook.com](https://developers.facebook.com) cria uma app do tipo **Business**. Em **App settings → Basic** copia o *App ID* e o *App Secret* (`META_APP_ID`, `META_APP_SECRET`).
2. Na app, adiciona o produto **Facebook Login for Business** e cria uma **Configuration**:
   - tipo de token **System-user access token** (recomendado: não expira) — ou *User access token* (expira ~60 dias e é preciso voltar a ligar);
   - ativos: a Página de Facebook e a conta de Instagram;
   - permissões: `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `business_management`.
   Copia o *Configuration ID* para `META_LOGIN_CONFIG_ID`.
3. Em **Facebook Login for Business → Settings → Valid OAuth Redirect URIs** acrescenta `https://O-TEU-DOMINIO/api/meta/callback` (e `http://localhost:3000/api/meta/callback` para desenvolvimento).
4. Como as contas são do teu próprio negócio, chega o Standard Access (a tua conta do Facebook tem de ter um papel na app); não precisas de App Review.
5. Depois do deploy, em **Marca → Ligar com Facebook** fazes login na Meta, escolhes a Página e o Instagram, e a app grava as contas da marca na tabela `accounts` com o token **encriptado** (AES-256-GCM, chave `TOKEN_ENC_KEY`). A publicação e as métricas usam sempre o token da conta; sem conta ligada não se agenda.
   - Alternativa sem browser: se definires `META_ACCESS_TOKEN` (token de um utilizador de sistema do Business Manager), aparece também **Ligar com o token do servidor**.

### 3. Variáveis de ambiente
Copia `.env.example` para `.env.local` e preenche. Gera o `CRON_SECRET` com `openssl rand -hex 32` e a `TOKEN_ENC_KEY` com `openssl rand -base64 32` (se a perderes, tens de voltar a ligar as contas).
Põe o teu email em `ALLOWED_EMAILS`.

### 4. Deploy na Vercel
1. Importa o repositório na Vercel.
2. Adiciona as mesmas variáveis de ambiente.
3. Deploy.

### 5. Agendamentos (Supabase Cron)
1. Supabase → **Database → Extensions**: ativa `pg_cron` e `pg_net`.
2. Edita `supabase/cron.sql` com o URL da Vercel e o `CRON_SECRET`, e corre-o no SQL Editor.

Isto cria três jobs: publicar o que está devido (a cada 5 min), recolher métricas (de hora a hora) e verificar os tokens das contas (todos os dias). Uma conta com token inválido passa a *Voltar a ligar* e aparece um aviso no topo do estúdio.

### 6. Primeira marca
Entra na app → **Marca**. Preenche tom de voz, público, pilares, oferta, CTA e cores — é daqui que o Claude tira o contexto. Quanto mais concreto, melhor.

---

## Desenvolvimento

### No Paradev
O ficheiro `.paradev/config.json` já está configurado: cada workspace novo corre `npm install` e copia o `.env.local`
da pasta principal do repositório; o botão **Run** arranca `npm run dev`. Basta criares o `.env.local` uma vez, na pasta principal.

### Comandos

```bash
npm install
npm run dev              # http://localhost:3000
npm test                 # testes unitários (Meta, horas de Lisboa, normalização, estatísticas)
npm run typecheck
npm run preview:slides   # gera slides de exemplo em /tmp/slides-preview (sem Supabase)
```

Para testar os endpoints de cron localmente:
```bash
curl -X POST http://localhost:3000/api/cron/publish -H "Authorization: Bearer $CRON_SECRET"
```

## Skills

As skills de marketing (`social`, `copywriting`, `ad-creative`, `ads`, de coreyhaines31/marketingskills, MIT) estão em `skills/`:

- **Na app**: ao gerar, escolhes a intenção. *Orgânico* usa `social` + `copywriting`; *pago* usa `ad-creative` + `ads` + `copywriting`.
  Os playbooks vão num bloco de sistema com prompt caching. Cada conteúdo mostra que skills foram usadas.
  O mapa está em `src/lib/ai/skills.ts` (`SKILL_SETS`).
- **No Claude Code**: `.claude/skills` aponta para `skills/`, por isso as mesmas skills estão disponíveis ao trabalhar no projeto.

Detalhes e como atualizar: `skills/README.md`.

## Notas técnicas

- **Slides**: `src/lib/carousel/template.tsx` (JSX → PNG via `next/og`/Satori → JPEG via `sharp`). O Instagram só aceita JPEG na API. Fontes Playfair Display + Inter (OFL) em `assets/fonts`. Emojis são removidos dos slides (ficam na legenda).
- **Publicação**: `src/lib/meta/instagram.ts` (contentores → carrossel → `media_publish`) e `src/lib/meta/facebook.ts` (fotos não publicadas → post com `attached_media`, com o token da página).
- **Sem duplicados**: `claim_due_publications()` usa `FOR UPDATE SKIP LOCKED`; publicações presas >15 min são retomadas. Falhas temporárias da Meta repetem até 3 vezes (10/20 min).
- **Segurança**: RLS em todas as tabelas (só o dono), proxy exige sessão (e email em `ALLOWED_EMAILS`), cron autenticado com segredo comparado em tempo constante.
- **Limites da Meta**: antes de cada publicação no Instagram a app consulta `content_publishing_limit` (a quota não está fixa no código); quota esgotada → nova tentativa mais tarde. Carrosséis de 2 a 10 imagens.
- **Aprendizagens**: ao rejeitar com comentário, o comentário é guardado e entra nas próximas gerações dessa marca. Também podes escrevê-las à mão em **Marca**.
