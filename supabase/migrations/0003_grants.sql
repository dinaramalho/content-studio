-- Permissões nas tabelas para a API do Supabase.
-- Os projetos novos do Supabase já não dão estas permissões automaticamente no schema public,
-- e sem elas a app recebe "permission denied" (42501) em todas as tabelas.
-- Quem vê o quê continua a ser decidido pelo RLS (só o dono); anon não recebe nada.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tabelas criadas em migrações futuras recebem as mesmas permissões.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
