import { DynamicStructuredTool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import { tools as financeTools } from "mcp_server/tools";

/**
 * Tools financeiras embutidas no MESMO processo do Next.js (in-process), sem
 * HTTP nem porta 3001. Reaproveita 100% da lógica definida em `mcp_server/tools`
 * (validação zod + PostgREST) — apenas adapta o contrato MCP para o formato de
 * tool que o LLM/LangGraph consome.
 *
 * Cada tool só toca o Supabase quando o GPT decide acioná-la (sob demanda).
 */
function buildTools(): StructuredToolInterface[] {
  return financeTools.map(
    (tool) =>
      new DynamicStructuredTool({
        name: tool.name,
        description: tool.description,
        // inputSchema é um ZodRawShape; z.object() o transforma no schema da tool.
        schema: z.object(tool.inputSchema),
        func: async (input: Record<string, unknown>) => {
          const result = await tool.handler(input ?? {});
          // O handler retorna { content: [{ text }] }; devolvemos o texto (JSON)
          // para o modelo interpretar — inclusive em caso de erro amigável.
          return result.content.map((c) => c.text).join("\n");
        },
      }),
  );
}

let toolsPromise: Promise<StructuredToolInterface[]> | null = null;

/** Carrega (e memoiza) as tools financeiras. */
export function getMcpTools(): Promise<StructuredToolInterface[]> {
  if (!toolsPromise) toolsPromise = Promise.resolve(buildTools());
  return toolsPromise;
}
