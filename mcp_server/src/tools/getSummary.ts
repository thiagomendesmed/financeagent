import { z } from "zod";
import { expensesRequest, pg } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  from: isoDate.nullish().describe("Data inicial (inclusive), YYYY-MM-DD."),
  to: isoDate.nullish().describe("Data final (inclusive), YYYY-MM-DD."),
  group_by: z.literal("category").nullish().describe("Agrupa os totais por categoria."),
};

const schema = z.object(shape);

type Row = { amount: number; category: string | null };

export const getSummary: ToolDefinition<typeof shape> = {
  name: "get_summary",
  description:
    "Retorna o total gasto (e contagem) num período. Use group_by='category' para totais por categoria.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from, to, group_by } = parsed.data;

    const parts = ["select=amount,category"];
    if (from) parts.push(pg.gte("spent_at", from));
    if (to) parts.push(pg.lte("spent_at", to));

    try {
      const rows = await expensesRequest<Row[]>("GET", { query: parts.join("&") });
      const total = rows.reduce((s, r) => s + Number(r.amount), 0);
      const result: Record<string, unknown> = {
        total: round2(total),
        count: rows.length,
      };

      if (group_by === "category") {
        const map = new Map<string, number>();
        for (const r of rows) {
          const key = r.category ?? "sem categoria";
          map.set(key, (map.get(key) ?? 0) + Number(r.amount));
        }
        result.by_category = [...map.entries()]
          .map(([category, t]) => ({ category, total: round2(t) }))
          .sort((a, b) => b.total - a.total);
      }

      return ok(result);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao calcular o resumo.");
    }
  },
};

const round2 = (n: number) => Math.round(n * 100) / 100;
