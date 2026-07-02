import { z } from "zod";
import { restRequest, type Budget } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const shape = {
  category: z.string().min(1, "Informe a categoria.").describe("Categoria, ex: alimentação."),
  monthly_limit: z
    .number()
    .positive("O limite deve ser maior que zero.")
    .describe("Limite de gasto mensal em reais para a categoria."),
};

const schema = z.object(shape);

export const setBudget: ToolDefinition<typeof shape> = {
  name: "set_budget",
  description:
    "Define (ou atualiza) o orçamento mensal de uma categoria. Se já existir um orçamento para a categoria, ele é sobrescrito.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { category, monthly_limit } = parsed.data;

    try {
      const rows = await restRequest<Budget[]>("budgets", "POST", {
        query: "on_conflict=category",
        body: { category, monthly_limit },
        upsert: true,
      });
      return ok({ budget: rows[0] });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao definir o orçamento.");
    }
  },
};
