import { z } from "zod";
import { expensesRequest, restRequest, pg, type Budget } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");
const round2 = (n: number) => Math.round(n * 100) / 100;

const shape = {
  from: isoDate.nullish().describe("Início do período a avaliar (ex: 1º dia do mês)."),
  to: isoDate.nullish().describe("Fim do período a avaliar (ex: hoje)."),
};

const schema = z.object(shape);

type ExpRow = { amount: number; category: string | null };

export const checkBudget: ToolDefinition<typeof shape> = {
  name: "check_budget",
  description:
    "Compara os gastos por categoria com os orçamentos definidos e indica quais estão dentro do limite e quais estouraram. Informe from/to para limitar ao mês atual.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from, to } = parsed.data;

    try {
      const budgets = await restRequest<Budget[]>("budgets", "GET", {
        query: "select=category,monthly_limit&order=category.asc",
      });
      if (budgets.length === 0) {
        return ok({ message: "Nenhum orçamento definido ainda.", budgets: [] });
      }

      const parts = ["select=amount,category"];
      if (from) parts.push(pg.gte("spent_at", from));
      if (to) parts.push(pg.lte("spent_at", to));
      const expenses = await expensesRequest<ExpRow[]>("GET", { query: parts.join("&") });

      const spentByCat = new Map<string, number>();
      for (const e of expenses) {
        const key = e.category ?? "sem categoria";
        spentByCat.set(key, (spentByCat.get(key) ?? 0) + Number(e.amount));
      }

      const result = budgets.map((b) => {
        const spent = round2(spentByCat.get(b.category) ?? 0);
        const limit = Number(b.monthly_limit);
        return {
          category: b.category,
          limit,
          spent,
          remaining: round2(limit - spent),
          pct_used: round2((spent / limit) * 100),
          status: spent > limit ? "estourou" : "ok",
        };
      });

      return ok({ period: { from: from ?? null, to: to ?? null }, budgets: result });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao verificar os orçamentos.");
    }
  },
};
