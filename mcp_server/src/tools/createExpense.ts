import { z } from "zod";
import { expensesRequest, type Expense } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  amount: z.number().positive("O valor da despesa deve ser maior que zero."),
  description: z.string().min(1, "A descrição não pode ser vazia."),
  category: z.string().min(1).nullish().describe("Categoria, ex: alimentação."),
  spent_at: isoDate.nullish().describe("Data da despesa (default: hoje)."),
};

const schema = z.object(shape);

export const createExpense: ToolDefinition<typeof shape> = {
  name: "create_expense",
  description:
    "Cria uma nova despesa. Requer valor (>0) e descrição; categoria e data são opcionais.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { amount, description, category, spent_at } = parsed.data;

    const body: Record<string, unknown> = { amount, description };
    if (category) body.category = category;
    if (spent_at) body.spent_at = spent_at;

    try {
      const rows = await expensesRequest<Expense[]>("POST", { body });
      return ok({ created: rows[0] });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao criar a despesa.");
    }
  },
};
