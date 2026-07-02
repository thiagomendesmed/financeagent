# Manual de Implantação — Crie o seu próprio Agente

Este manual ensina a pegar este código e transformá-lo no **seu** agente conversacional,
apontando para **o seu Supabase** (com as suas tabelas), independente do domínio.

O template original é de finanças (tabela `expenses`), mas a arquitetura serve para
qualquer domínio CRUD: tarefas, clientes, estoque, agendamentos, etc. A ideia é:

> **Ler o schema real do Supabase → adaptar as tools (MCP) e o prompt à realidade → testar.**

Há duas formas de seguir este manual:
- **Manualmente** (uma pessoa editando os arquivos), ou
- **Com um agente de IA** (ex: Claude Code) que executa o fluxo da seção
  [§7 "Roteiro para um agente de IA"](#7-roteiro-para-um-agente-de-ia).

---

## 1. Visão geral da arquitetura

```
web (Next.js chat)  →  agent (LangGraph + LLM)  →  mcp_server (MCP/Streamable HTTP)  →  Supabase (PostgREST)
```

| Camada | Pasta | O que faz | Você adapta? |
|---|---|---|---|
| Frontend | `web/` | Chat com streaming | Raramente (só textos/UI) |
| Agente | `agent/` | LLM interpreta intenção e orquestra tools | **Sim** — o system prompt |
| MCP Server | `mcp_server/` | Valida entrada e fala com o banco | **Sim** — as tools e o schema |
| Dados | Supabase | Tabelas + PostgREST | Você usa o **seu** |

> Regra de ouro: **toda lógica de dados vive nas tools do `mcp_server/`.** O grafo do
> agente quase nunca muda. Para um novo domínio, você troca as tools e o prompt — só isso.

---

## 2. Pré-requisitos

- Node.js 20+ e `pnpm` (`npm i -g pnpm`).
- Um projeto **Supabase** (o seu).
- Uma chave de LLM (por padrão **OpenAI**; veja §8 para trocar de provider).

Credenciais do Supabase (em *Project Settings → API*):
- `SUPABASE_URL` — ex: `https://abcd.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` — chave `service_role` (secreta; só no servidor).

---

## 3. Setup inicial

```bash
pnpm install
cp .env.example .env
```

Preencha `.env`:

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SUA-SERVICE-ROLE-KEY
MCP_PORT=3001
MCP_SERVER_URL=http://localhost:3001/mcp
```

> O `.env` fica na **raiz** do monorepo e é lido tanto pelo `mcp_server` quanto pelo `web`.

---

## 4. Ler o schema real do Supabase (introspecção)

Antes de adaptar o código, descubra **quais tabelas e colunas** existem no seu banco.
O PostgREST expõe um documento OpenAPI com tudo — sem precisar de senha de banco:

```bash
# Lista tabelas e colunas (estrutura) do seu Supabase:
curl -s "$SUPABASE_URL/rest/v1/" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" | \
  python3 -c "import sys,json; d=json.load(sys.stdin); \
print('\n'.join(f'TABELA {t}:\n  ' + ', '.join(p.get('properties',{}).keys()) \
for t,p in d.get('definitions',{}).items()))"
```

Saída típica (exemplo de um banco de tarefas):

```
TABELA tasks:
  id, title, status, due_date, priority, created_at
TABELA projects:
  id, name, created_at
```

Alternativa via **SQL Editor** do Supabase (mostra tipos e obrigatoriedade):

```sql
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;
```

Anote, para cada tabela que o agente vai usar:
- **nome da tabela**;
- **colunas**: nome, tipo, se é obrigatória (`NOT NULL` sem default), e a **chave primária**.

> Se o seu banco ainda estiver vazio, use `supabase/schema.sql` como ponto de partida
> (edite os campos) e aplique no SQL Editor.

---

## 5. Adaptar o MCP Server às suas tabelas

Aqui está o coração da adaptação. Mapeie sua tabela → tools. Use a tabela `expenses`
do template como referência e troque pelos seus campos.

### 5.1. Cliente do banco — `mcp_server/src/supabase.ts`

1. Troque a **interface** que descreve a linha pela sua tabela:

```ts
// Antes (template de finanças):
export interface Expense {
  id: string;
  amount: number;
  description: string;
  category: string | null;
  spent_at: string;
  created_at: string;
}

// Depois (exemplo: tarefas):
export interface Task {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  priority: number | null;
  created_at: string;
}
```

2. O helper `expensesRequest()` está fixado na tabela `expenses` (`/rest/v1/expenses`).
   Generalize para receber o nome da tabela:

```ts
export async function tableRequest<T>(
  table: string,                 // ex: "tasks"
  method: Method,
  opts: RequestOptions = {},
): Promise<T> {
  const url = `${REST_BASE}/${table}${opts.query ? `?${opts.query}` : ""}`;
  // ...resto idêntico ao expensesRequest atual...
}
```

   (Ou simplesmente renomeie `expensesRequest` → `tableRequest` com o parâmetro extra
   e atualize as chamadas nas tools.)

### 5.2. As tools — `mcp_server/src/tools/*.ts`

Cada arquivo em `tools/` é **uma operação**. O padrão de cada tool é sempre o mesmo:

```ts
const shape = { /* parâmetros que o LLM vai preencher (zod) */ };
const schema = z.object(shape);

export const minhaTool: ToolDefinition<typeof shape> = {
  name: "nome_da_tool",
  description: "Frase clara — o LLM lê isto para decidir quando usar.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    try {
      const rows = await tableRequest<MinhaLinha[]>("minha_tabela", "GET", { /* query/body */ });
      return ok({ /* resultado */ });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha na operação.");
    }
  },
};
```

Para cada tool, ajuste **3 coisas**:

1. **`shape` (zod):** os campos da sua tabela e suas validações
   (`z.string()`, `z.number().positive()`, `z.string().uuid()`, datas com regex, etc.).
2. **`name` e `description`:** em linguagem natural — é o que o LLM usa para escolher a tool.
3. **A chamada ao banco:** tabela, querystring (filtros) ou body.

Mapeamento operação → PostgREST (use os helpers `pg.eq/gte/lte`):

| Operação | Método | PostgREST |
|---|---|---|
| Listar | `GET` | `?col=eq.valor&order=...&limit=...` |
| Criar | `POST` | body JSON (`Prefer: return=representation`) |
| Atualizar | `PATCH` | `?id=eq.<id>` + body |
| Remover | `DELETE` | `?id=eq.<id>` |
| Resumo/contagem | `GET` | `?select=...` + agregação em memória |

> **Dica:** renomeie os arquivos para o seu domínio
> (`listExpenses.ts` → `listTasks.ts`, etc.) para manter o código legível.

### 5.3. Registrar as tools — `mcp_server/src/tools/index.ts`

Importe e liste suas tools no array `tools`. É só isso que o servidor precisa para expô-las:

```ts
export const tools: ToolDefinition[] = [
  listTasks,
  createTask,
  updateTask,
  deleteTask,
  // adicione/remova à vontade
];
```

> **Adicionar capacidade = adicionar um arquivo em `tools/` e incluí-lo aqui.**
> O agente descobre a nova tool automaticamente, sem mexer no grafo.

---

## 6. Adaptar o agente — `agent/src/prompts.ts`

O system prompt é o "manual" que o LLM segue. Reescreva-o para o seu domínio descrevendo:

1. **Quem é o agente** (ex: "assistente de tarefas", "controle de estoque").
2. **As tools disponíveis** — liste `name` + o que cada uma faz (o LLM cruza com a intenção).
3. **Regras de extração** — como mapear a fala do usuário para os parâmetros das tools
   (campos obrigatórios, valores default, inferências óbvias).
4. **Estilo da resposta** — idioma, formato (ex: datas, moeda), tom, e como comunicar erros.

> O grafo (`agent/src/graph.ts`, `nodes.ts`) **não precisa mudar**: ele só faz o loop
> "pensar → chamar tool → observar → responder". As tools vêm do MCP automaticamente.

Se mudar o nome/quantidade de tools, **não há nada a fazer no grafo** — apenas garanta que
o prompt as descreve bem.

---

## 7. Roteiro para um agente de IA

Se você está usando um agente de IA (ex: Claude Code) para implantar, siga esta ordem.
Cada passo é verificável antes de avançar.

1. **Coletar credenciais** do usuário (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   chave do LLM) e gravar no `.env` da raiz.
2. **Introspeccionar o schema** com o `curl` da [§4](#4-ler-o-schema-real-do-supabase-introspecção).
   Listar tabelas, colunas, tipos e a PK de cada tabela relevante.
3. **Confirmar com o usuário** quais tabelas e operações o agente deve suportar
   (listar/criar/atualizar/remover/resumir).
4. **Adaptar `mcp_server/`**:
   - atualizar a(s) interface(s) e generalizar o cliente em `supabase.ts` ([§5.1](#51-cliente-do-banco--mcp_serversrcsupabasets));
   - editar/criar os arquivos em `tools/` com os campos e validações reais ([§5.2](#52-as-tools--mcp_serversrctoolsts));
   - registrar tudo em `tools/index.ts` ([§5.3](#53-registrar-as-tools--mcp_serversrctoolsindexts)).
5. **Reescrever `agent/src/prompts.ts`** para o domínio ([§6](#6-adaptar-o-agente--agentsrcpromptsts)).
6. **Typecheck**: `pnpm --filter mcp_server typecheck && pnpm --filter agent typecheck`.
7. **Testar as tools** isoladamente ([§9](#9-testar)) — preferir um registro de teste real
   no Supabase do usuário e depois removê-lo.
8. **Testar o chat** ponta-a-ponta ([§9](#9-testar)).
9. **Entregar**: atualizar `docs/TOOLS.md` com o contrato real das tools e instruir o
   usuário sobre como rodar (§10) e fazer deploy (§11).

**Princípios para o agente seguir:**
- Nunca invente colunas — use **apenas** o que a introspecção retornou.
- Campos `NOT NULL` sem default viram parâmetros **obrigatórios** (zod sem `.optional()`).
- Respeite a PK real (pode não ser `id` uuid) ao montar `update`/`delete`.
- Não exponha a `service_role` key fora do `mcp_server`.

---

## 8. Trocar o provider de LLM (opcional)

Por padrão usa OpenAI em `agent/src/graph.ts`:

```ts
const model = new ChatOpenAI({ model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", temperature: 0 });
```

Para usar outro provider, troque a classe (a interface `.bindTools()` é a mesma):

```ts
// Anthropic (Claude):  pnpm --filter agent add @langchain/anthropic
import { ChatAnthropic } from "@langchain/anthropic";
const model = new ChatAnthropic({ model: "claude-sonnet-4-6", temperature: 0 });
```

Ajuste a variável de API key correspondente no `.env` (ex: `ANTHROPIC_API_KEY`).

---

## 9. Testar

**Subir o MCP Server:**

```bash
pnpm dev:mcp        # http://localhost:3001/mcp
curl -s http://localhost:3001/health
```

**Listar as tools registradas** (confirma que o servidor enxerga suas tools):

```bash
curl -s -X POST http://localhost:3001/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | sed 's/^data: //'
```

**Chamar uma tool diretamente** (ex: criar um registro de teste):

```bash
curl -s -X POST http://localhost:3001/mcp \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call",
       "params":{"name":"create_task","arguments":{"title":"comprar pão"}}}' | sed 's/^data: //'
```

**Testar o chat ponta-a-ponta:**

```bash
pnpm dev:web        # http://localhost:3000  (mantenha o MCP rodando em outro terminal)
```

Converse com o agente e verifique se ele chama as tools certas e responde corretamente.

---

## 10. Rodar em desenvolvimento

Dois terminais (o agente precisa do MCP Server no ar):

```bash
pnpm dev:mcp   # terminal 1 — MCP Server (porta 3001)
pnpm dev:web   # terminal 2 — chat Next.js (porta 3000)
```

---

## 11. Deploy (resumo)

- **`web/` (Next.js):** deploy na Vercel. Configure as variáveis de ambiente
  (`OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MCP_SERVER_URL`).
- **`mcp_server/`:** é um processo Node/Express stateless — pode rodar em qualquer host
  (container, VM, serviço de Node). Exponha o `/mcp` por HTTPS e aponte `MCP_SERVER_URL`
  do `web` para essa URL pública.
- **Supabase:** já está hospedado; garanta que a `service_role` key só é usada no servidor.

> **Segurança:** no MVP single-user a `service_role` key bypassa RLS. Para multi-usuário,
> habilite **Row Level Security** nas tabelas e propague o **JWT do usuário** do frontend
> até o PostgREST (trocando o header `Authorization` por requisição no `supabase.ts`).

---

## 12. Checklist final de adaptação

- [ ] `.env` preenchido com o Supabase e o LLM do usuário.
- [ ] Schema real introspeccionado ([§4](#4-ler-o-schema-real-do-supabase-introspecção)).
- [ ] Interface(s) de linha e cliente do banco atualizados (`supabase.ts`).
- [ ] Tools criadas/editadas com campos e validações reais (`tools/*.ts`).
- [ ] Tools registradas em `tools/index.ts`.
- [ ] System prompt reescrito para o domínio (`prompts.ts`).
- [ ] `pnpm typecheck` passa em `mcp_server` e `agent`.
- [ ] `tools/list` e `tools/call` testados via curl.
- [ ] Chat testado ponta-a-ponta.
- [ ] `docs/TOOLS.md` atualizado com o contrato real.
```
