# Arquitetura

Agente financeiro conversacional em três camadas desacopladas, cada uma deployável
de forma independente.

```
┌──────────────────────────────────────────────────────────────────┐
│  web/ (Next.js App Router)                                         │
│  • UI de chat (components/Chat.tsx)                                │
│  • POST /api/chat → faz stream da resposta do agente              │
└───────────────────────────┬──────────────────────────────────────┘
                            │  messages[]  (stream de texto)
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│  agent/ (LangGraph TS)                                             │
│  • ChatOpenAI interpreta a intenção (prompt engineering)          │
│  • Grafo: START → callModel → [shouldContinue] → tools → ... → END│
│  • Carrega as tools do MCP via MultiServerMCPClient               │
└───────────────────────────┬──────────────────────────────────────┘
                            │  MCP / Streamable HTTP
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│  mcp_server/ (@modelcontextprotocol/sdk)                          │
│  • StreamableHTTPServerTransport em POST /mcp                     │
│  • 5 tools (zod valida a entrada antes de tocar o banco)         │
│  • supabase.ts → chama PostgREST                                  │
└───────────────────────────┬──────────────────────────────────────┘
                            │  REST (/rest/v1/expenses)
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│  Supabase (PostgREST + Postgres)                                  │
│  • tabela public.expenses                                        │
└──────────────────────────────────────────────────────────────────┘
```

## Fluxo de uma requisição

1. Usuário digita "gastei 50 reais no almoço hoje" no chat.
2. `web` envia o histórico para `POST /api/chat`.
3. `agent` roda o grafo: o node `callModel` (GPT) interpreta a intenção e decide
   chamar `create_expense` com `{ amount: 50, description: "almoço", spent_at: hoje }`.
4. O node `tools` executa a tool via MCP (Streamable HTTP).
5. `mcp_server` valida o payload com zod e faz `POST /rest/v1/expenses` no Supabase.
6. A resposta REST volta ao MCP, que retorna o resultado estruturado ao agente.
7. O agente volta ao `callModel`, que formata uma confirmação em PT-BR.
8. `web` renderiza o texto via stream.

## Por que essa separação

- **MCP Server** concentra validação e acesso a dados → o agente nunca fala direto com o banco.
- **Agent** concentra orquestração/LLM → nodes minimalistas, lógica de negócio fica nas tools.
- **Web** concentra apresentação → troca de frontend sem tocar no agente.

## Escalabilidade

- Nova capacidade financeira = **um novo arquivo em `mcp_server/src/tools/`**, registrado
  automaticamente em `server.ts`. O agente descobre a tool via MCP sem alterar o grafo.
- Outro modelo de LLM = trocar `OPENAI_MODEL` (ou o provider em `agent/src/nodes.ts`).
- Multi-usuário = habilitar RLS no Supabase e propagar o JWT pelo MCP.
