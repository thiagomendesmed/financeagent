-- Schema do Agente Financeiro (single-user MVP)
-- Aplique no SQL Editor do Supabase.

create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  amount      numeric(12, 2) not null check (amount > 0),
  description text not null,
  category    text,
  spent_at    date not null default current_date,
  created_at  timestamptz not null default now()
);

-- Índices úteis para filtros por data e categoria.
create index if not exists expenses_spent_at_idx on public.expenses (spent_at desc);
create index if not exists expenses_category_idx on public.expenses (category);

-- View opcional de resumo por categoria (usada por get_summary se preferir agregar no banco).
create or replace view public.expense_summary as
select
  category,
  count(*)        as count,
  sum(amount)     as total
from public.expenses
group by category;

-- IMPORTANTE (MVP single-user):
-- O MCP Server acessa via service_role key, que bypassa RLS.
-- NÃO exponha a service_role key no frontend.
-- Para multi-usuário no futuro: habilite RLS e propague o JWT do usuário.
-- alter table public.expenses enable row level security;
