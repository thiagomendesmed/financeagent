import { expensesRequest } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const shape = {};
const round2 = (n: number) => Math.round(n * 100) / 100;

type Row = { category: string | null; amount: number };

export const getCategories: ToolDefinition<typeof shape> = {
  name: "get_categories",
  description:
    "Lista as categorias de despesa existentes, com quantidade e total gasto em cada uma. Útil quando o usuário pergunta 'quais categorias eu tenho?'.",
  inputSchema: shape,
  handler: async () => {
    try {
      const rows = await expensesRequest<Row[]>("GET", { query: "select=category,amount" });
      const map = new Map<string, { count: number; total: number }>();
      for (const r of rows) {
        const key = r.category ?? "sem categoria";
        const cur = map.get(key) ?? { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(r.amount);
        map.set(key, cur);
      }
      const categories = [...map.entries()]
        .map(([category, v]) => ({ category, count: v.count, total: round2(v.total) }))
        .sort((a, b) => b.total - a.total);
      return ok({ count: categories.length, categories });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao listar categorias.");
    }
  },
};
