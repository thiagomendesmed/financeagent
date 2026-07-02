import { z } from "zod";
import { expensesRequest, pg, type Expense } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const shape = {
  id: z.string().uuid("Informe um id (uuid) válido."),
};

const schema = z.object(shape);

export const deleteExpense: ToolDefinition<typeof shape> = {
  name: "delete_expense",
  description: "Remove uma despesa pelo id.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { id } = parsed.data;

    try {
      const rows = await expensesRequest<Expense[]>("DELETE", { query: pg.eq("id", id) });
      if (rows.length === 0) return fail("Nenhuma despesa encontrada com esse id.");
      return ok({ deleted: rows[0] });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao remover a despesa.");
    }
  },
};
