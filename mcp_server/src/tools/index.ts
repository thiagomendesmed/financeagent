import { addIncome } from "./addIncome.js";
import { checkBudget } from "./checkBudget.js";
import { comparePeriods } from "./comparePeriods.js";
import { createExpense } from "./createExpense.js";
import { deleteExpense } from "./deleteExpense.js";
import { getBalance } from "./getBalance.js";
import { getCategories } from "./getCategories.js";
import { getStats } from "./getStats.js";
import { getSummary } from "./getSummary.js";
import { listExpenses } from "./listExpenses.js";
import { listIncomes } from "./listIncomes.js";
import { monthlyBreakdown } from "./monthlyBreakdown.js";
import { setBudget } from "./setBudget.js";
import type { ToolDefinition } from "./types.js";
import { updateExpense } from "./updateExpense.js";

/**
 * Registro central das tools. Para adicionar uma nova capacidade financeira,
 * crie o arquivo da tool e inclua-o aqui — o server.ts registra todas em loop.
 */
export const tools: ToolDefinition[] = [
  // Despesas
  listExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getSummary,
  // Consultas / análise
  getCategories,
  getStats,
  monthlyBreakdown,
  comparePeriods,
  // Orçamentos
  setBudget,
  checkBudget,
  // Receitas / saldo
  addIncome,
  listIncomes,
  getBalance,
];
