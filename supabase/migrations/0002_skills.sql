-- Intenção do conteúdo (orgânico/pago) e skills usadas na geração.
alter table public.content_items
  add column intent text not null default 'organic' check (intent in ('organic', 'paid')),
  add column skills_used text[] not null default '{}';
