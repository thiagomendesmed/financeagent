import { z } from "zod";
import { expensesRequest, pg, type Expense } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  category: z.string().min(1).nullish().describe("Filtra por categoria, ex: transporte."),
  search: z
    .string()
    .min(1)
    .nullish()
    .describe(
      "Busca por texto na DESCRIÇÃO da despesa (ex: aluguel, internet, gasolina, cinema). " +
        "Use quando o usuário cita um item específico pelo nome, não uma categoria.",
    ),
  from: isoDate.nullish().describe("Data inicial (inclusive), YYYY-MM-DD."),
  to: isoDate.nullish().describe("Data final (inclusive), YYYY-MM-DD."),
  order_by: z
    .enum(["spent_at", "amount"])
    .nullish()
    .describe("Ordenar por data (spent_at) ou valor (amount). Default: spent_at."),
  order_dir: z
    .enum(["asc", "desc"])
    .nullish()
    .describe(
      "Direção: asc (crescente) ou desc (decrescente). Default: desc. " +
        "Para a despesa mais cara use amount/desc; mais barata, amount/asc (com limit 1).",
    ),
  limit: z.number().int().min(1).max(100).nullish().describe("Máx. de itens (default 20)."),
};

const schema = z.object(shape);

// Palavras curtas/conectivos que não ajudam a identificar a despesa.
const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "a", "o", "as", "os", "e", "com",
  "no", "na", "em", "um", "uma", "para", "que", "ao",
]);

/** Monta um filtro PostgREST que casa a descrição com QUALQUER palavra do termo. */
function searchClause(term: string): string {
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[(),.*]/g, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  if (words.length === 0) return pg.ilike("description", term);
  return `or=(${words.map((w) => `description.ilike.*${w}*`).join(",")})`;
}

export const listExpenses: ToolDefinition<typeof shape> = {
  name: "list_expenses",
  description:
    "Lista despesas, com filtros opcionais por categoria, busca por descrição (search) e intervalo de datas. Sem filtros, retorna as despesas mais recentes.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { category, search, from, to } = parsed.data;
    const limit = parsed.data.limit ?? 20;
    const orderBy = parsed.data.order_by ?? "spent_at";
    const orderDir = parsed.data.order_dir ?? "desc";

    const parts = [`order=${orderBy}.${orderDir}`, `limit=${limit}`];
    if (category) parts.push(pg.eq("category", category));
    if (search) parts.push(searchClause(search));
    if (from) parts.push(pg.gte("spent_at", from));
    if (to) parts.push(pg.lte("spent_at", to));

    try {
      const rows = await expensesRequest<Expense[]>("GET", { query: parts.join("&") });
      return ok({ count: rows.length, expenses: rows });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao listar despesas.");
    }
  },
};
