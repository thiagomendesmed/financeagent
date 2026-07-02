import type { ZodRawShape } from "zod";

/**
 * Resultado padrão de uma tool MCP (subset do que o SDK espera).
 */
export interface ToolResult {
  content: { type: "text"; text: string }[];
  isError?: boolean;
  // Index signature exigida pelo tipo CallToolResult do SDK MCP.
  [key: string]: unknown;
}

/**
 * Contrato de uma tool. Cada arquivo em `tools/` exporta um objeto deste tipo,
 * e `server.ts` registra todos automaticamente — adicionar tool = adicionar arquivo.
 */
export interface ToolDefinition<Shape extends ZodRawShape = ZodRawShape> {
  name: string;
  description: string;
  /** Schema zod "cru" (ZodRawShape) — o SDK MCP valida a entrada com ele. */
  inputSchema: Shape;
  handler: (args: Record<string, unknown>) => Promise<ToolResult>;
}

/** Helper: monta um resultado de sucesso a partir de um objeto JSON. */
export function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

/** Helper: monta um resultado de erro amigável. */
export function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify({ error: message }) }], isError: true };
}
