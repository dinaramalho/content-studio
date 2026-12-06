-- Content Studio — migração 0004 (a partir de replica/schema.sql, 2026-12-06)
-- Evolui o esquema de 0001–0003 para cobrir a spec Meta (docs/SPEC-meta.md) e as funcionalidades
-- mapeadas do Blotato (replica/recon.md).
--
-- Convenções (iguais a 0001):
--   * id uuid, owner_id = auth.uid(), created_at/updated_at timestamptz (UTC)
--   * RLS "só o dono" em todas as tabelas; crons e webhooks usam a service role
--   * métricas em jsonb; "sem dados" = chave ausente/null, nunca 0
--   * estados com check constraints

-- ═══ 1. Tabelas existentes: alterações ═════════════════════════════════════

-- 1.1 Marca: campos do kit de marca que faltam (S20)
alter table public.brands
  add column website        text,
  add column location       text not null default '',   -- onde estão os clientes
  add column timezone       text not null default 'Europe/Lisbon',
  add column updated_at     timestamptz not null default now();
create trigger brands_touch before update on public.brands
  for each row execute function public.touch_updated_at();

-- 1.2 ideas → topics (banco de temas da spec)
alter table public.ideas rename to topics;
alter index public.ideas_brand_status_idx rename to topics_brand_status_idx;
alter table public.topics
  add column pillar text not null default 'value' check (pillar in ('value', 'humor', 'product')),  -- mistura 70/20/10
  add column origin text not null default 'manual'
    check (origin in ('manual', 'comment', 'reference', 'ai', 'context')),
  add column updated_at timestamptz not null default now();
alter table public.content_items rename column idea_id to topic_id;
create trigger topics_touch before update on public.topics
  for each row execute function public.touch_updated_at();

-- 1.3 Conteúdos: estado "em revisão", aprovação explícita, mais formatos, template
alter table public.content_items drop constraint content_items_status_check;
alter table public.content_items add constraint content_items_status_check
  check (status in ('draft', 'in_review', 'approved', 'scheduled', 'published', 'rejected', 'failed'));
alter table public.content_items drop constraint content_items_format_check;
alter table public.content_items add constraint content_items_format_check
  check (format in ('carousel', 'single_image', 'reel', 'story'));
alter table public.content_items
  add column title          text not null default '',
  add column template       text,                                  -- id do template de slides (código)
  add column template_fields jsonb not null default '{}'::jsonb,   -- campos editáveis do template (S10)
  add column media          jsonb not null default '[]'::jsonb,    -- [{path, kind: image|video, alt_text}] no Storage privado
  add column is_ai_generated boolean not null default true,        -- rótulo de IA da Meta
  add column approved_at    timestamptz,
  add column approved_by    uuid references auth.users (id) on delete set null,
  add column week_batch     date;                                  -- "Week of Posts": segunda-feira do lote
-- Regra do CLAUDE.md na base de dados: não se agenda/publica sem aprovação registada.
-- Linhas antigas já aprovadas por "decideContent": a decisão foi humana, regista-se com a data da última alteração.
update public.content_items set approved_at = updated_at
 where status in ('approved', 'scheduled', 'published') and approved_at is null;
alter table public.content_items add constraint approval_required
  check (status not in ('approved', 'scheduled', 'published') or approved_at is not null);
create index content_items_topic_idx on public.content_items (topic_id);
create index content_items_week_idx on public.content_items (brand_id, week_batch);

-- ═══ 2. Contas sociais (tokens encriptados, só servidor) ═══════════════════
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id         uuid not null references public.brands (id) on delete cascade,
  platform         text not null check (platform in ('instagram', 'facebook')),
  external_id      text not null,          -- ig-user-id ou page-id
  page_id          text,                   -- página associada (IG via página)
  ad_account_id    text,                   -- fase pago
  username         text,
  -- token de Página (não expira) ou de utilizador de sistema; AES-256-GCM na app (TOKEN_ENC_KEY)
  token_ciphertext bytea,
  token_iv         bytea,
  token_expires_at timestamptz,            -- null = não expira
  scopes           text[] not null default '{}',
  status           text not null default 'connected'
                   check (status in ('connected', 'needs_reconnect', 'revoked')),
  last_checked_at  timestamptz,            -- cron debug_token
  last_error       text,
  webhook_subscribed boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (owner_id, platform, external_id)
);
create index accounts_brand_idx on public.accounts (brand_id);
create trigger accounts_touch before update on public.accounts
  for each row execute function public.touch_updated_at();
-- O cliente nunca lê tokens: o RLS dá acesso à linha, as colunas do token ficam de fora.
-- (Um revoke só de colunas não chega: o 0003 dá select à tabela inteira e esse grant prevalece.)
revoke select, insert, update on public.accounts from authenticated;
grant select (id, owner_id, brand_id, platform, external_id, page_id, ad_account_id, username,
              token_expires_at, scopes, status, last_checked_at, last_error, webhook_subscribed,
              created_at, updated_at)
  on public.accounts to authenticated;
-- Ligar/atualizar contas é sempre feito no servidor (service role), que é quem escreve os tokens.

-- Publicações passam a apontar para a conta (em vez de só "platform")
alter table public.publications
  add column account_id    uuid references public.accounts (id) on delete restrict,
  add column publish_mode  text not null default 'at' check (publish_mode in ('now', 'at', 'next_slot')),
  add column slot_id       uuid,                       -- fk abaixo, depois de schedule_slots
  add column container_id  text,                       -- container IG (expira 24 h)
  add column utm           jsonb not null default '{}'::jsonb,
  add column updated_at    timestamptz not null default now();
alter table public.publications drop constraint publications_content_item_id_platform_key;
create unique index publications_item_account_uq on public.publications (content_item_id, account_id)
  where status <> 'cancelled';
create index publications_account_idx on public.publications (account_id, published_at desc);
create trigger publications_touch before update on public.publications
  for each row execute function public.touch_updated_at();

-- ═══ 3. Calendário: slots semanais recorrentes (S01) ═══════════════════════
create table public.schedule_slots (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id    uuid not null references public.brands (id) on delete cascade,
  local_time  time not null,                         -- hora local da marca (brands.timezone)
  weekdays    smallint[] not null check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(weekdays) > 0),
  account_ids uuid[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index schedule_slots_brand_idx on public.schedule_slots (brand_id, active);
alter table public.publications
  add constraint publications_slot_fk foreign key (slot_id) references public.schedule_slots (id) on delete set null;
-- Um slot só serve um post por conta: next_slot nunca põe dois posts no mesmo instante.
create unique index publications_account_time_uq on public.publications (account_id, scheduled_at)
  where status in ('scheduled', 'publishing') and slot_id is not null;

-- ═══ 4. Contexto, agente e prompts (S03–S08, S18) ══════════════════════════
create table public.context_sources (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id       uuid not null references public.brands (id) on delete cascade,
  kind           text not null check (kind in ('text', 'article', 'youtube', 'pdf', 'rule', 'audio', 'web_research')),
  name           text not null default '',
  input          text not null,                      -- texto, URL ou caminho no Storage
  instructions   text not null default '',           -- pré-processamento ("Advanced settings")
  extracted_text text,
  status         text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  error          text,
  enabled        boolean not null default true,      -- entra nos próximos pedidos
  saved          boolean not null default false,     -- biblioteca de fontes
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index context_sources_brand_idx on public.context_sources (brand_id, saved, created_at desc);
create trigger context_sources_touch before update on public.context_sources
  for each row execute function public.touch_updated_at();

create table public.agent_messages (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id    uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid references public.content_items (id) on delete cascade,  -- null = conversa geral
  role        text not null check (role in ('user', 'assistant')),
  body        text not null,
  draft_ids   uuid[] not null default '{}',          -- rascunhos criados/alterados nesta mensagem
  model       text,
  created_at  timestamptz not null default now()
);
create index agent_messages_thread_idx on public.agent_messages (brand_id, content_item_id, created_at);

create table public.prompts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id    uuid references public.brands (id) on delete cascade,   -- null = todas as marcas
  title       text not null,
  description text not null default '',
  purpose     text not null default 'post' check (purpose in ('post', 'platform', 'video', 'transform', 'long')),
  -- 5 secções: context, writing_style, planning, output, input ({source}, {writing_style}, {guidelines})
  body        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index prompts_brand_idx on public.prompts (brand_id, purpose);
create trigger prompts_touch before update on public.prompts
  for each row execute function public.touch_updated_at();
alter table public.content_items
  add column prompt_id uuid references public.prompts (id) on delete set null;
create index content_items_prompt_idx on public.content_items (prompt_id);

-- ═══ 5. Métricas (spec §4.3, §6) ═══════════════════════════════════════════
create table public.metric_snapshots (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  publication_id uuid not null references public.publications (id) on delete cascade,
  age            text not null check (age in ('6h', '12h', '18h', '24h', '48h', '7d', '30d')),  -- 6/12/18h só stories
  captured_at    timestamptz not null default now(),
  metrics        jsonb,            -- null = API devolveu vazio ("sem dados"); nunca 0 por omissão
  error          text,
  unique (publication_id, age)     -- idempotente: o cron pode correr duas vezes
);
create index metric_snapshots_pub_idx on public.metric_snapshots (publication_id, captured_at desc);
-- public.metrics (0001) fica só para leitura do histórico; deixa de receber escritas.

create table public.account_daily (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  account_id  uuid not null references public.accounts (id) on delete cascade,
  day         date not null,
  metrics     jsonb,               -- reach, followers_count, …; null = sem dados
  captured_at timestamptz not null default now(),
  unique (account_id, day)
);

-- ═══ 6. Pago e ciclo semanal (spec §3, §4.4) ═══════════════════════════════
create table public.paid_candidates (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  publication_id uuid not null references public.publications (id) on delete cascade,
  reason         jsonb not null,   -- {saves_shares, median_30d, rule}
  boost_eligibility jsonb,         -- boost_eligibility_info lido da Meta
  decision       text not null default 'pending' check (decision in ('pending', 'promote', 'new_ad', 'dismiss')),
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  unique (publication_id)
);

create table public.growth_log (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id   uuid not null references public.brands (id) on delete cascade,
  week_start date not null,
  body       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (brand_id, week_start)
);

create table public.lessons_log (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id   uuid not null references public.brands (id) on delete cascade,
  week_start date not null,
  worked     text not null default '',
  didnt      text not null default '',
  changes    text not null default '',
  created_at timestamptz not null default now(),
  unique (brand_id, week_start)
);

-- ═══ 7. Inbox (S12) ════════════════════════════════════════════════════════
create table public.contacts (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users (id) on delete cascade,
  account_id       uuid not null references public.accounts (id) on delete cascade,
  platform_user_id text not null,   -- IGSID / PSID
  username         text,
  email            text,            -- email gate
  follows          boolean,         -- follow gate (null = desconhecido)
  window_open_until timestamptz,    -- janela de 24 h para mensagens
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (account_id, platform_user_id)
);
create trigger contacts_touch before update on public.contacts
  for each row execute function public.touch_updated_at();

create table public.inbox_threads (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users (id) on delete cascade,
  account_id       uuid not null references public.accounts (id) on delete cascade,
  kind             text not null check (kind in ('comments', 'dm')),
  external_id      text not null,   -- media id (comments) ou conversation id (dm)
  publication_id   uuid references public.publications (id) on delete set null,
  contact_id       uuid references public.contacts (id) on delete set null,
  last_activity_at timestamptz not null default now(),
  unread           int not null default 0,
  unique (account_id, kind, external_id)
);
create index inbox_threads_list_idx on public.inbox_threads (account_id, kind, last_activity_at desc);

create table public.inbox_messages (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  thread_id     uuid not null references public.inbox_threads (id) on delete cascade,
  external_id   text not null,      -- comment id / message id (idempotência)
  parent_external_id text,          -- resposta a comentário
  contact_id    uuid references public.contacts (id) on delete set null,
  direction     text not null check (direction in ('in', 'out')),
  body          text not null default '',
  sent_by       text check (sent_by in ('human', 'automation')),
  created_at    timestamptz not null,
  unique (thread_id, external_id)
);
create index inbox_messages_thread_idx on public.inbox_messages (thread_id, created_at);
create index inbox_messages_retention_idx on public.inbox_messages (created_at);  -- limpeza aos 45 dias

-- ═══ 8. Automações de DM (S13, S14) ════════════════════════════════════════
create table public.dm_automations (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id  uuid not null references public.accounts (id) on delete restrict,  -- fixa após criação
  name        text not null,
  state       text not null default 'draft' check (state in ('draft', 'published', 'paused')),
  -- config: {triggers:{comment:{scope:any|post, publication_id}, dm:bool}, keywords:[],
  --          message:{text≤640, buttons:[{label≤20,url}]≤3}, opening_dm, follow_gate (só IG),
  --          email_gate, public_reply, webhook_url, follow_up:{after_minutes,text}}
  config      jsonb not null,
  published_config jsonb,          -- a versão que corre; edições ficam em config até "Save and Publish"
  published_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index dm_automations_account_idx on public.dm_automations (account_id, state);
create trigger dm_automations_touch before update on public.dm_automations
  for each row execute function public.touch_updated_at();

create table public.dm_runs (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users (id) on delete cascade,
  automation_id    uuid not null references public.dm_automations (id) on delete cascade,
  contact_id       uuid not null references public.contacts (id) on delete cascade,
  trigger_event_id text not null,  -- comment id / message id
  step             text not null default 'opening_dm'
                   check (step in ('opening_dm', 'follow_gate', 'email_gate', 'message', 'webhook', 'follow_up', 'done')),
  status           text not null default 'running' check (status in ('running', 'waiting', 'done', 'failed', 'expired')),
  next_action_at   timestamptz,    -- follow-up / expiração do tap (30 dias)
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (automation_id, trigger_event_id)   -- o mesmo comentário nunca dispara duas vezes
);
create index dm_runs_due_idx on public.dm_runs (status, next_action_at);
create index dm_runs_contact_idx on public.dm_runs (contact_id);
create trigger dm_runs_touch before update on public.dm_runs
  for each row execute function public.touch_updated_at();

-- ═══ 9. Webhooks recebidos e registo de ações (S25) ═══════════════════════
create table public.webhook_events (
  id          uuid primary key default gen_random_uuid(),
  source      text not null check (source in ('meta')),
  event_key   text not null,       -- hash(object, entry.id, field, value.id/mid, time)
  payload     jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error       text,
  unique (source, event_key)
);
create index webhook_events_pending_idx on public.webhook_events (processed_at) where processed_at is null;
-- Sem owner_id: só a service role lê/escreve (RLS ligado sem políticas).

create table public.activity_log (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('publish', 'media', 'account', 'dm', 'metrics', 'context', 'ai')),
  status      text not null check (status in ('processing', 'success', 'failed')),
  subject_id  uuid,                -- publication/account/automation…
  message     text not null default '',
  detail      jsonb not null default '{}'::jsonb,   -- código de erro Meta, fbtrace_id, …
  created_at  timestamptz not null default now()
);
create index activity_log_list_idx on public.activity_log (owner_id, kind, status, created_at desc);

-- ═══ 10. RLS ═══════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['accounts', 'schedule_slots', 'context_sources', 'agent_messages', 'prompts',
                           'metric_snapshots', 'account_daily', 'paid_candidates', 'growth_log', 'lessons_log',
                           'contacts', 'inbox_threads', 'inbox_messages', 'dm_automations', 'dm_runs',
                           'activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated
         using (owner_id = (select auth.uid()))
         with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;
alter table public.webhook_events enable row level security;  -- nenhuma política: só service role

-- ═══ 11. Storage: media privado com URLs assinados (spec §4.2) ═════════════
insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;
create policy media_owner on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- O bucket público "slides" (0001) passa a privado depois de migrar a publicação para URLs assinados:
-- update storage.buckets set public = false where id = 'slides';

-- ═══ 12. Funções de cron ═══════════════════════════════════════════════════
-- Snapshots devidos: publicações publicadas cuja idade passou um checkpoint ainda não recolhido.
create or replace function public.due_metric_snapshots(max_rows int default 50)
returns table (publication_id uuid, age text)
language sql stable security definer set search_path = public as $$
  with ages(age, after) as (
    values ('24h', interval '24 hours'), ('48h', interval '48 hours'),
           ('7d', interval '7 days'), ('30d', interval '30 days')
  )
  select p.id, a.age
    from publications p
    cross join ages a
   where p.status = 'published'
     and p.published_at + a.after <= now()
     and p.published_at + a.after > now() - interval '3 days'      -- não recuperar checkpoints muito antigos
     and not exists (select 1 from metric_snapshots s where s.publication_id = p.id and s.age = a.age)
   order by p.published_at
   limit max_rows;
$$;
revoke all on function public.due_metric_snapshots(int) from public, anon, authenticated;
grant execute on function public.due_metric_snapshots(int) to service_role;

-- Passos de DM devidos (follow-ups e expirações), sem duplicados entre execuções.
create or replace function public.claim_due_dm_runs(max_rows int default 20)
returns setof public.dm_runs
language sql security definer set search_path = public as $$
  update public.dm_runs r
     set status = 'running', next_action_at = null
   where r.id in (
     select id from public.dm_runs
      where status = 'waiting' and next_action_at <= now()
      order by next_action_at
      limit max_rows
      for update skip locked)
  returning r.*;
$$;
revoke all on function public.claim_due_dm_runs(int) from public, anon, authenticated;
grant execute on function public.claim_due_dm_runs(int) to service_role;

-- ═══ 13. Editor de vídeo (S26, S27) ════════════════════════════════════════
-- O projeto é um documento: a timeline inteira vive em jsonb (composição Remotion), versionada por "revision".
-- timeline = {fps, width, height, aspect, duration_frames,
--             tracks:[{id, clips:[{id, type: text|image|video|audio|shape|group|caption,
--                                  from, duration, props:{…}, layout?, children?, enter?, exit?,
--                                  keyframes:{opacity:[{frame,value}], …},
--                                  media?:{path, status: draft|generating|ready|failed, prompt, model, variants:[]}}]}]}
create table public.video_projects (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id        uuid not null references public.brands (id) on delete cascade,
  content_item_id uuid references public.content_items (id) on delete set null,  -- post que vai usar o export
  name            text not null default 'Vídeo sem título',
  template        text,                                   -- template de origem (código)
  aspect          text not null default '9:16' check (aspect in ('16:9', '9:16', '4:5', '1:1')),
  output          text not null default 'video' check (output in ('video', 'slideshow')),
  timeline        jsonb not null,
  revision        int not null default 1,                 -- concorrência otimista ao gravar
  thumbnail_path  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index video_projects_brand_idx on public.video_projects (brand_id, updated_at desc);
create index video_projects_item_idx on public.video_projects (content_item_id);
create trigger video_projects_touch before update on public.video_projects
  for each row execute function public.touch_updated_at();

create table public.video_exports (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  project_id  uuid not null references public.video_projects (id) on delete cascade,
  revision    int not null,                                -- revisão do projeto exportada
  output      text not null check (output in ('video', 'slideshow')),
  status      text not null default 'queued' check (status in ('queued', 'rendering', 'done', 'failed')),
  progress    real,
  files       text[] not null default '{}',                -- caminhos no bucket media (mp4 ou JPEGs por ordem)
  error       text,
  created_at  timestamptz not null default now(),
  finished_at timestamptz,
  unique (project_id, revision, output)                    -- não renderizar duas vezes a mesma versão
);
create index video_exports_project_idx on public.video_exports (project_id, created_at desc);
create index video_exports_queue_idx on public.video_exports (status, created_at) where status in ('queued', 'rendering');

alter table public.video_exports enable row level security;
alter table public.video_projects enable row level security;
create policy owner_all on public.video_projects for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy owner_all on public.video_exports for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
