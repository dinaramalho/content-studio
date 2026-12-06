-- Content Studio — migração 0005: publicação manual (6 dez. 2026)
-- Até a ligação à Meta estar feita, quem publica é a pessoa: a app prepara tudo, a pessoa publica
-- no Instagram/Facebook e marca como publicado. As métricas podem ser registadas à mão.
--   * publications.method: 'manual' (por omissão) ou 'api'. O cron só toca nas 'api'.
--   * metric_snapshots.source: 'api' ou 'manual'.
-- Correr no SQL Editor do Supabase (tudo ou nada).

begin;

-- 1. Como é feita cada publicação. As que já existem foram feitas pela API.
alter table public.publications
  add column method text not null default 'api' check (method in ('manual', 'api'));
alter table public.publications alter column method set default 'manual';

-- 2. De onde veio cada snapshot de métricas.
alter table public.metric_snapshots
  add column source text not null default 'api' check (source in ('api', 'manual'));

-- 3. O cron de publicação só reserva publicações feitas pela API.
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
      where method = 'api'
        and ((status = 'scheduled' and scheduled_at <= now())
          or (status = 'publishing' and locked_at < now() - interval '15 minutes'))
      order by scheduled_at
      limit max_rows
      for update skip locked
   )
  returning p.*;
$$;
revoke all on function public.claim_due_publications(int) from public, anon, authenticated;
grant execute on function public.claim_due_publications(int) to service_role;

-- 4. O cron de métricas só recolhe das publicações feitas pela API (as manuais registam-se à mão).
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
     and p.method = 'api'
     and p.published_at + a.after <= now()
     and p.published_at + a.after > now() - interval '3 days'
     and not exists (select 1 from metric_snapshots s where s.publication_id = p.id and s.age = a.age)
   order by p.published_at
   limit max_rows;
$$;
revoke all on function public.due_metric_snapshots(int) from public, anon, authenticated;
grant execute on function public.due_metric_snapshots(int) to service_role;

-- 5. Lembretes: publicações manuais agendadas, por hora.
create index publications_manual_due_idx on public.publications (owner_id, scheduled_at)
  where method = 'manual' and status = 'scheduled';

commit;
