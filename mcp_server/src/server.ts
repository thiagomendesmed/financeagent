import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { tools } from "./tools/index.js";

/**
 * Cria um McpServer e registra todas as tools financeiras.
 * Cada conexão HTTP recebe sua própria instância (stateless).
 */
export function buildServer(): McpServer {
  const server = new McpServer({
    name: "finance-mcp",
    version: "0.1.0",
  });

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      // O SDK já validou a entrada contra inputSchema antes de chamar o handler.
      async (args: Record<string, unknown>) => tool.handler(args ?? {}),
    );
  }

  return server;
}
