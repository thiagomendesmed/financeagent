import { z } from "zod";
import { restRequest, pg, type Income } from "../supabase.js";
import { fail, ok, type ToolDefinition } from "./types.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato YYYY-MM-DD.");

const shape = {
  from: isoDate.nullish().describe("Data inicial (inclusive), YYYY-MM-DD."),
  to: isoDate.nullish().describe("Data final (inclusive), YYYY-MM-DD."),
  limit: z.number().int().min(1).max(100).nullish().describe("Máx. de itens (default 20)."),
};

const schema = z.object(shape);

export const listIncomes: ToolDefinition<typeof shape> = {
  name: "list_incomes",
  description: "Lista as receitas (entradas), com filtro opcional por intervalo de datas.",
  inputSchema: shape,
  handler: async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Entrada inválida.");
    const { from, to } = parsed.data;
    const limit = parsed.data.limit ?? 20;

    const parts = ["order=received_at.desc", `limit=${limit}`];
    if (from) parts.push(pg.gte("received_at", from));
    if (to) parts.push(pg.lte("received_at", to));

    try {
      const rows = await restRequest<Income[]>("incomes", "GET", { query: parts.join("&") });
      return ok({ count: rows.length, incomes: rows });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Falha ao listar receitas.");
    }
  },
};
