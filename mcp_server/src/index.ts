import dotenv from "dotenv";
// Carrega o .env da raiz do monorepo (dois níveis acima de src/index.ts).
dotenv.config({ path: new URL("../../.env", import.meta.url) });

import express, { type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./server.js";

const PORT = Number(process.env.MCP_PORT ?? 3001);

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", server: "finance-mcp" });
});

/**
 * Endpoint MCP (Streamable HTTP), modo stateless: cada requisição cria uma
 * instância nova de server + transport. Simples e escalável horizontalmente.
 */
app.post("/mcp", async (req: Request, res: Response) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
  });

  res.on("close", () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("[mcp] erro ao processar requisição:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Erro interno do servidor MCP." },
        id: null,
      });
    }
  }
});

// Em modo stateless não há sessão para GET/DELETE.
const methodNotAllowed = (_req: Request, res: Response) =>
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Método não permitido (servidor stateless)." },
    id: null,
  });
app.get("/mcp", methodNotAllowed);
app.delete("/mcp", methodNotAllowed);

app.listen(PORT, () => {
  console.log(`🟢 Finance MCP Server ouvindo em http://localhost:${PORT}/mcp`);
});
