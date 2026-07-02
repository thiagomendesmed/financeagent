# Agente Financeiro 💸

Agente conversacional de finanças pessoais. Você fala em linguagem natural, o **GPT**
interpreta a intenção e, quando uma ação financeira é necessária, o **agente LangGraph**
invoca uma **tool do MCP Server**, que valida a entrada e fala com o **Supabase (PostgREST)**.

```
web (Next.js)  →  agent (LangGraph + GPT)  →  mcp_server (MCP/Streamable HTTP)  →  Supabase
```

## Stack

- **Frontend:** Next.js (App Router), chat com streaming.
- **Agente:** LangGraph TS + `@langchain/openai` + `@langchain/mcp-adapters`.
- **MCP Server:** `@modelcontextprotocol/sdk` (Streamable HTTP) + zod + PostgREST.
- **Dados:** Supabase (Postgres + PostgREST), single-user (MVP).

## Setup

```bash
pnpm install
cp .env.example .env   # preencha OPENAI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
```

1. Aplique `supabase/schema.sql` no SQL Editor do Supabase.
2. Suba o MCP Server: `pnpm dev:mcp` (porta 3001).
3. Suba o web: `pnpm dev:web` (porta 3000) → abra http://localhost:3000.

## Documentação

- [`docs/MANUAL.md`](docs/MANUAL.md) — **guia para criar o seu próprio agente** apontando
  para qualquer Supabase: introspeccionar as tabelas reais e adaptar tools/prompt ao seu domínio.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — diagrama e fluxo.
- [`docs/TOOLS.md`](docs/TOOLS.md) — contrato das 5 tools do agente (template de finanças).

## Exemplos de uso (chat)

- "gastei 50 reais no almoço hoje" → cria despesa
- "quanto gastei esse mês?" → resumo
- "lista minhas despesas de transporte" → listagem
- "muda a última despesa pra 55 reais" → atualização
- "apaga essa despesa" → remoção
