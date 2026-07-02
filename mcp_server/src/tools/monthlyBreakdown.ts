import { expensesRequest } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const shape = {};
const round2 = (n: number) => Math.round(n * 100) / 100;

type Row = { amount: number; spent_at: string };

export const monthlyBreakdown: ToolDefinition<typeof shape> = {
  name: "monthly_breakdown",
  description:
    "Total de despesas agrupado por mês (YYYY-MM), com contagem. Útil para ver a evolução/tendência dos gastos ao longo dos meses.",
  inputSchema: shape,
  handler: async () => {
    try {
      const rows = await expensesRequest<Row[]>("GET", { query: "select=amount,spent_at" });
      const map = new Map<string, { count: number; total: number }>();
      for (const r of rows) {
        const month = String(r.spent_at).slice(0, 7); // YYYY-MM
        const cur = map.get(month) ?? { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(r.amount);
        map.set(month, cur);
      }
      const months = [...map.entries()]
        .map(([month, v]) => ({ month, count: v.count, total: round2(v.total) }))
        .sort((a, b) => a.month.localeCompare(b.month));
      return ok({ count: months.length, months });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao montar o resumo mensal.");
    }
  },
};
