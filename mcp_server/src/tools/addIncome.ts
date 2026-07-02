import { z } from "zod";
import { restRequest, type Income } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  amount: z.number().positive("O valor da receita deve ser maior que zero."),
  description: z.string().min(1, "A descrição não pode ser vazia."),
  source: z.string().min(1).nullish().describe("Origem, ex: salário, freelance."),
  received_at: isoDate.nullish().describe("Data do recebimento (default: hoje)."),
};

const schema = z.object(shape);

export const addIncome: ToolDefinition<typeof shape> = {
  name: "add_income",
  description:
    "Registra uma receita (entrada de dinheiro). Requer valor (>0) e descrição; origem e data são opcionais.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { amount, description, source, received_at } = parsed.data;

    const body: Record<string, unknown> = { amount, description };
    if (source) body.source = source;
    if (received_at) body.received_at = received_at;

    try {
      const rows = await restRequest<Income[]>("incomes", "POST", { body });
      return ok({ created: rows[0] });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao registrar a receita.");
    }
  },
};
