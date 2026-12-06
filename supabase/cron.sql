-- Content Studio — agendamentos com Supabase Cron (pg_cron + pg_net)
-- Corre isto UMA vez no SQL Editor do Supabase, depois de fazeres deploy da app.
-- Antes: Database → Extensions → ativa "pg_cron" e "pg_net".
--
-- 1) Guarda o URL da app e o CRON_SECRET no Vault (substitui os valores):
select vault.create_secret('https://O-TEU-DOMINIO.vercel.app', 'content_studio_url');
select vault.create_secret('O-MESMO-VALOR-DO-CRON_SECRET', 'content_studio_cron_secret');

-- 2) Função auxiliar que chama um endpoint da app com o segredo.
create or replace function public.call_content_studio(path text)
returns bigint
language sql
security definer
set search_path = public
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'content_studio_url') || path,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'content_studio_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$$;
revoke all on function public.call_content_studio(text) from public, anon, authenticated;

-- 3) Publicar o que está devido — a cada 5 minutos.
select cron.schedule('content-studio-publish', '*/5 * * * *', $$ select public.call_content_studio('/api/cron/publish') $$);

-- 4) Recolher métricas — de hora a hora (cada publicação é lida no máximo 1x por ~20 h).
select cron.schedule('content-studio-metrics', '7 * * * *', $$ select public.call_content_studio('/api/cron/metrics') $$);

-- 5) Verificar os tokens das contas (debug_token) — todos os dias às 06:15 UTC.
--    Se já tinhas corrido este ficheiro antes, corre só esta linha.
select cron.schedule('content-studio-tokens', '15 6 * * *', $$ select public.call_content_studio('/api/cron/tokens') $$);

-- Ver execuções:   select * from cron.job_run_details order by start_time desc limit 20;
-- Ver respostas:   select * from net._http_response order by created desc limit 20;
-- Desligar:        select cron.unschedule('content-studio-publish');
