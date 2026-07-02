import { z } from "zod";
import { expensesRequest, pg } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");
const round2 = (n: number) => Math.round(n * 100) / 100;

const shape = {
  from_a: isoDate.describe("Início do período A (ex: mês atual), YYYY-MM-DD."),
  to_a: isoDate.describe("Fim do período A, YYYY-MM-DD."),
  from_b: isoDate.describe("Início do período B (ex: mês anterior), YYYY-MM-DD."),
  to_b: isoDate.describe("Fim do período B, YYYY-MM-DD."),
};

const schema = z.object(shape);

type Row = { amount: number };

async function totalIn(from: string, to: string): Promise<{ total: number; count: number }> {
  const query = ["select=amount", pg.gte("spent_at", from), pg.lte("spent_at", to)].join("&");
  const rows = await expensesRequest<Row[]>("GET", { query });
  return { total: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), count: rows.length };
}

export const comparePeriods: ToolDefinition<typeof shape> = {
  name: "compare_periods",
  description:
    "Compara o total de despesas entre dois períodos (A e B), retornando a diferença e a variação percentual. Ex: comparar o mês atual com o mês anterior.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from_a, to_a, from_b, to_b } = parsed.data;

    try {
      const [a, b] = await Promise.all([totalIn(from_a, to_a), totalIn(from_b, to_b)]);
      const diff = round2(a.total - b.total);
      const pct = b.total === 0 ? null : round2((diff / b.total) * 100);
      return ok({
        period_a: { from: from_a, to: to_a, ...a },
        period_b: { from: from_b, to: to_b, ...b },
        difference: diff,
        pct_change: pct,
      });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao comparar os períodos.");
    }
  },
};
