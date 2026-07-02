import { z } from "zod";
import { expensesRequest, restRequest, pg } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");
const round2 = (n: number) => Math.round(n * 100) / 100;

const shape = {
  from: isoDate.nullish().describe("Data inicial (inclusive), YYYY-MM-DD."),
  to: isoDate.nullish().describe("Data final (inclusive), YYYY-MM-DD."),
};

const schema = z.object(shape);

type AmountRow = { amount: number };

function sumQuery(dateCol: string, from?: string | null, to?: string | null): string {
  const parts = ["select=amount"];
  if (from) parts.push(pg.gte(dateCol, from));
  if (to) parts.push(pg.lte(dateCol, to));
  return parts.join("&");
}

export const getBalance: ToolDefinition<typeof shape> = {
  name: "get_balance",
  description:
    "Calcula o saldo (receitas − despesas) num período opcional, retornando também o total de receitas e de despesas.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from, to } = parsed.data;

    try {
      const [incomes, expenses] = await Promise.all([
        restRequest<AmountRow[]>("incomes", "GET", { query: sumQuery("received_at", from, to) }),
        expensesRequest<AmountRow[]>("GET", { query: sumQuery("spent_at", from, to) }),
      ]);
      const incomeTotal = round2(incomes.reduce((s, r) => s + Number(r.amount), 0));
      const expenseTotal = round2(expenses.reduce((s, r) => s + Number(r.amount), 0));
      return ok({
        income_total: incomeTotal,
        expense_total: expenseTotal,
        balance: round2(incomeTotal - expenseTotal),
      });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao calcular o saldo.");
    }
  },
};
