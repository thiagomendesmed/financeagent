import { z } from "zod";
import { expensesRequest, pg, type Expense } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  id: z.string().uuid("Informe um id (uuid) válido."),
  amount: z.number().positive("O valor deve ser maior que zero.").nullish(),
  description: z.string().min(1, "A descrição não pode ser vazia.").nullish(),
  category: z.string().min(1).nullish(),
  spent_at: isoDate.nullish(),
};

const schema = z
  .object(shape)
  .refine(
    (v) =>
      // != null trata undefined E null (campo não preenchido pelo modelo) como ausente.
      v.amount != null ||
      v.description != null ||
      v.category != null ||
      v.spent_at != null,
    { message: "Informe ao menos um campo para atualizar além do id." },
  );

export const updateExpense: ToolDefinition<typeof shape> = {
  name: "update_expense",
  description:
    "Atualiza uma despesa existente pelo id. Informe apenas os campos que mudaram.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { id, ...fields } = parsed.data;

    const body = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v != null),
    );

    try {
      const rows = await expensesRequest<Expense[]>("PATCH", {
        query: pg.eq("id", id),
        body,
      });
      if (rows.length === 0) return fail("Nenhuma despesa encontrada com esse id.");
      return ok({ updated: rows[0] });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao atualizar a despesa.");
    }
  },
};
