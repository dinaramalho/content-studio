-- Content Studio — esquema inicial (Fase 1)
-- Uma conta (a tua). Todas as tabelas têm owner_id e RLS: só o dono vê e altera.
-- Os endpoints de cron usam a service role (que ignora RLS).

create extension if not exists pgcrypto;

-- ─── Marcas ────────────────────────────────────────────────────────────────
create table public.brands (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null,
  slug          text not null,
  language      text not null default 'pt-PT',
  handle        text,                       -- @ da conta (aparece no último slide)
  voice         text not null default '',   -- tom de voz
  audience      text not null default '',   -- público-alvo
  pillars       text not null default '',   -- pilares de conteúdo (um por linha)
  offer         text not null default '',   -- oferta principal (para CTAs e conteúdos pagos)
  cta           text not null default '',   -- CTA por defeito
  colors        jsonb not null default '{"background":"#14110F","surface":"#211C18","text":"#F7F1E8","accent":"#C9A227","muted":"#B5A999"}'::jsonb,
  ig_user_id    text,                       -- ID da conta Instagram profissional
  fb_page_id    text,                       -- ID da página de Facebook
  created_at    timestamptz not null default now(),
  unique (owner_id, slug)
);

-- ─── Ideias ────────────────────────────────────────────────────────────────
create table public.ideas (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id    uuid not null references public.brands (id) on delete cascade,
  title       text not null,
  notes       text not null default '',
  source_url  text,
  status      text not null default 'new' check (status in ('new', 'used', 'discarded')),
  created_at  timestamptz not null default now()
);
create index ideas_brand_status_idx on public.ideas (brand_id, status, created_at desc);

-- ─── Conteúdos ─────────────────────────────────────────────────────────────
-- status: draft → approved → scheduled → published  (ou rejected / failed)
-- channel: organic | paid | both  (decidido na revisão; "paid" fica à espera da Fase 3)
create table public.content_items (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id      uuid not null references public.brands (id) on delete cascade,
  idea_id       uuid references public.ideas (id) on delete set null,
  format        text not null default 'carousel' check (format in ('carousel', 'single_image')),
  hook          text not null default '',
  caption       text not null default '',
  hashtags      text[] not null default '{}',
  slides        jsonb not null default '[]'::jsonb,   -- [{kind, heading, body}]
  rationale     text not null default '',             -- porque é que o Claude acha que funciona
  suggested_channel text check (suggested_channel in ('organic', 'paid', 'both')),
  channel       text check (channel in ('organic', 'paid', 'both')),
  platforms     text[] not null default '{instagram}',
  status        text not null default 'draft'
                check (status in ('draft', 'approved', 'scheduled', 'published', 'rejected', 'failed')),
  review_notes  text not null default '',
  rendered_at   timestamptz,                          -- última renderização dos slides
  asset_urls    text[] not null default '{}',         -- JPEGs públicos, por ordem
  model         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index content_items_brand_status_idx on public.content_items (brand_id, status, created_at desc);

-- ─── Publicações (uma por plataforma) ──────────────────────────────────────
create table public.publications (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  platform        text not null check (platform in ('instagram', 'facebook')),
  status          text not null default 'scheduled'
                  check (status in ('scheduled', 'publishing', 'published', 'failed', 'cancelled')),
  scheduled_at    timestamptz not null,
  published_at    timestamptz,
  external_id     text,          -- id do media/post na Meta
  permalink       text,
  attempts        int not null default 0,
  last_error      text,
  locked_at       timestamptz,
  last_metrics_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (content_item_id, platform)
);
create index publications_due_idx on public.publications (status, scheduled_at);

-- ─── Métricas (snapshots) ──────────────────────────────────────────────────
create table public.metrics (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  publication_id  uuid not null references public.publications (id) on delete cascade,
  collected_at    timestamptz not null default now(),
  reach           int,
  likes           int,
  comments        int,
  saves           int,
  shares          int,
  interactions    int,
  raw             jsonb not null default '{}'::jsonb
);
create index metrics_publication_idx on public.metrics (publication_id, collected_at desc);

-- ─── Aprendizagens (alimentam as próximas gerações) ────────────────────────
create table public.learnings (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id    uuid not null references public.brands (id) on delete cascade,
  text        text not null,
  source      text not null default 'manual' check (source in ('manual', 'feedback', 'weekly')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index learnings_brand_idx on public.learnings (brand_id, active, created_at desc);

-- ─── updated_at automático ─────────────────────────────────────────────────
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger content_items_touch before update on public.content_items
  for each row execute function public.touch_updated_at();

-- ─── RLS: só o dono ────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['brands', 'ideas', 'content_items', 'publications', 'metrics', 'learnings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated
         using (owner_id = (select auth.uid()))
         with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ─── Reclamar publicações devidas (sem duplicados entre execuções) ─────────
-- Também recupera as que ficaram presas em "publishing" há mais de 15 min.
create or replace function public.claim_due_publications(max_rows int default 5)
returns setof public.publications
language sql
security definer
set search_path = public
as $$
  update public.publications p
     set status = 'publishing', locked_at = now(), attempts = p.attempts + 1
   where p.id in (
     select id from public.publications
      where (status = 'scheduled' and scheduled_at <= now())
         or (status = 'publishing' and locked_at < now() - interval '15 minutes')
      order by scheduled_at
      limit max_rows
      for update skip locked
   )
  returning p.*;
$$;
revoke all on function public.claim_due_publications(int) from public, anon, authenticated;
grant execute on function public.claim_due_publications(int) to service_role;

-- ─── Storage: bucket público para os slides (a Meta precisa de URLs públicos) ─
insert into storage.buckets (id, name, public)
values ('slides', 'slides', true)
on conflict (id) do nothing;
