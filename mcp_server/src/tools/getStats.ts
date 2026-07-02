import { z } from "zod";
import { expensesRequest, pg } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");
const round2 = (n: number) => Math.round(n * 100) / 100;

const shape = {
  from: isoDate.nullish().describe("Data inicial (inclusive), YYYY-MM-DD."),
  to: isoDate.nullish().describe("Data final (inclusive), YYYY-MM-DD."),
};

const schema = z.object(shape);

type Row = { amount: number; description: string; category: string | null };

export const getStats: ToolDefinition<typeof shape> = {
  name: "get_stats",
  description:
    "Estatísticas das despesas num período (opcional): quantidade, total, média, maior e menor despesa.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from, to } = parsed.data;

    const parts = ["select=amount,description,category"];
    if (from) parts.push(pg.gte("spent_at", from));
    if (to) parts.push(pg.lte("spent_at", to));

    try {
      const rows = await expensesRequest<Row[]>("GET", { query: parts.join("&") });
      if (rows.length === 0) {
        return ok({ count: 0, total: 0, average: 0, max: null, min: null });
      }
      const total = rows.reduce((s, r) => s + Number(r.amount), 0);
      const sorted = [...rows].sort((a, b) => Number(b.amount) - Number(a.amount));
      const fmt = (r: Row) => ({
        amount: Number(r.amount),
        description: r.description,
        category: r.category,
      });
      return ok({
        count: rows.length,
        total: round2(total),
        average: round2(total / rows.length),
        max: fmt(sorted[0]),
        min: fmt(sorted[sorted.length - 1]),
      });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao calcular estatísticas.");
    }
  },
};
