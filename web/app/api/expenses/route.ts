import { expensesRequest, type Expense } from "mcp_server/supabase";

// Lê os dados DIRETO da camada PostgREST (mesma fonte que as tools usam), porém
// SEM passar pelo LLM. Serve de "fonte da verdade" para conferir alucinação.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface CategorySummary {
  category: string;
  count: number;
  total: number;
}

export interface ExpensesSnapshot {
  fetchedAt: string;
  count: number;
  total: number;
  byCategory: CategorySummary[];
  expenses: Expense[];
}

export async function GET() {
  try {
    const expenses = await expensesRequest<Expense[]>("GET", {
      query: "select=*&order=spent_at.desc,created_at.desc",
    });

    const byCat = new Map<string, CategorySummary>();
    let total = 0;
    for (const e of expenses) {
      const amount = Number(e.amount);
      total += amount;
      const key = e.category ?? "sem categoria";
      const cur = byCat.get(key) ?? { category: key, count: 0, total: 0 };
      cur.count += 1;
      cur.total += amount;
      byCat.set(key, cur);
    }

    const snapshot: ExpensesSnapshot = {
      fetchedAt: new Date().toISOString(),
      count: expenses.length,
      total,
      byCategory: [...byCat.values()].sort((a, b) => b.total - a.total),
      expenses,
    };

    return Response.json(snapshot);
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Falha ao carregar despesas." },
      { status: 500 },
    );
  }
}
