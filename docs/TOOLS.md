# Tools do Agente Financeiro

O MCP Server (`mcp_server/`) expõe as tools abaixo via **Streamable HTTP** (`POST /mcp`).
O agente LangGraph as descobre automaticamente e o LLM (GPT) decide qual chamar a partir
da intenção do usuário.

Toda entrada é validada com **zod** antes de qualquer chamada ao Supabase. Em caso de
payload inválido ou erro do PostgREST, a tool retorna `isError: true` com uma mensagem
amigável, que o agente reformula em linguagem natural.

Datas no formato ISO `YYYY-MM-DD`. Valores em reais (número, sem símbolo).

---

## `list_expenses`

Lista despesas, com filtros opcionais.

| Parâmetro | Tipo | Obrigatório | Validação |
|---|---|---|---|
| `category` | string | não | — |
| `from` | string (data) | não | `YYYY-MM-DD` |
| `to` | string (data) | não | `YYYY-MM-DD` |
| `limit` | number | não | inteiro 1–100 (default 20) |

**PostgREST:** `GET /expenses?order=spent_at.desc&limit=...` (+ `category=eq.`, `spent_at=gte.`, `spent_at=lte.`)

**Exemplo de input**
```json
{ "category": "transporte", "from": "2026-06-01", "limit": 10 }
```

**Exemplo de output**
```json
{
  "count": 2,
  "expenses": [
    { "id": "…", "amount": 12.5, "description": "ônibus", "category": "transporte", "spent_at": "2026-06-20" },
    { "id": "…", "amount": 30,   "description": "uber",   "category": "transporte", "spent_at": "2026-06-18" }
  ]
}
```

---

## `create_expense`

Cria uma nova despesa.

| Parâmetro | Tipo | Obrigatório | Validação |
|---|---|---|---|
| `amount` | number | **sim** | `> 0` |
| `description` | string | **sim** | não vazio |
| `category` | string | não | — |
| `spent_at` | string (data) | não | `YYYY-MM-DD` (default: hoje) |

**PostgREST:** `POST /expenses` (header `Prefer: return=representation`)

**Exemplo de input**
```json
{ "amount": 50, "description": "almoço", "category": "alimentação", "spent_at": "2026-06-30" }
```

**Exemplo de output**
```json
{ "created": { "id": "…", "amount": 50, "description": "almoço", "category": "alimentação", "spent_at": "2026-06-30" } }
```

**Erros:** `amount <= 0` → "O valor da despesa deve ser maior que zero."

---

## `get_summary`

Retorna totais agregados por período e/ou categoria.

| Parâmetro | Tipo | Obrigatório | Validação |
|---|---|---|---|
| `from` | string (data) | não | `YYYY-MM-DD` |
| `to` | string (data) | não | `YYYY-MM-DD` |
| `group_by` | `"category"` | não | enum |

**PostgREST:** `GET /expenses?select=amount,category` (+ filtros de data) → agregação em memória.

**Exemplo de input**
```json
{ "from": "2026-06-01", "to": "2026-06-30", "group_by": "category" }
```

**Exemplo de output**
```json
{
  "total": 92.5,
  "count": 3,
  "by_category": [
    { "category": "transporte", "total": 42.5 },
    { "category": "alimentação", "total": 50 }
  ]
}
```

---

## `update_expense`

Atualiza campos de uma despesa existente.

| Parâmetro | Tipo | Obrigatório | Validação |
|---|---|---|---|
| `id` | string (uuid) | **sim** | uuid |
| `amount` | number | não | `> 0` |
| `description` | string | não | não vazio |
| `category` | string | não | — |
| `spent_at` | string (data) | não | `YYYY-MM-DD` |

Pelo menos um campo além de `id` deve ser informado.

**PostgREST:** `PATCH /expenses?id=eq.<id>` (header `Prefer: return=representation`)

**Exemplo de input**
```json
{ "id": "…", "amount": 55, "category": "alimentação" }
```

**Exemplo de output**
```json
{ "updated": { "id": "…", "amount": 55, "description": "almoço", "category": "alimentação", "spent_at": "2026-06-30" } }
```

**Erros:** id inexistente → "Nenhuma despesa encontrada com esse id."

---

## `delete_expense`

Remove uma despesa.

| Parâmetro | Tipo | Obrigatório | Validação |
|---|---|---|---|
| `id` | string (uuid) | **sim** | uuid |

**PostgREST:** `DELETE /expenses?id=eq.<id>` (header `Prefer: return=representation`)

**Exemplo de input**
```json
{ "id": "…" }
```

**Exemplo de output**
```json
{ "deleted": { "id": "…", "amount": 50, "description": "almoço" } }
```

**Erros:** id inexistente → "Nenhuma despesa encontrada com esse id."
