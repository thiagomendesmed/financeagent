import { ChatOpenAI } from "@langchain/openai";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { END, START, StateGraph, MessagesAnnotation } from "@langchain/langgraph";
import type { CompiledStateGraph } from "@langchain/langgraph";
import { getMcpTools } from "./mcpClient";
import { makeCallModel, shouldContinue } from "./nodes";

/**
 * Monta o grafo do agente:
 *
 *   START → callModel → (shouldContinue) ─┬─ tools → callModel → ...
 *                                         └─ END
 *
 * Toda a lógica de negócio vive nas tools (MCP). O grafo só orquestra o
 * loop "pensar → agir → observar".
 */
async function buildGraph() {
  const tools = await getMcpTools();

  const model = new ChatOpenAI({
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    temperature: 0,
  }).bindTools(tools);

  const workflow = new StateGraph(MessagesAnnotation)
    .addNode("callModel", makeCallModel(model))
    .addNode("tools", new ToolNode(tools))
    .addEdge(START, "callModel")
    .addConditionalEdges("callModel", shouldContinue, {
      tools: "tools",
      [END]: END,
    })
    .addEdge("tools", "callModel");

  return workflow.compile();
}

// Compila o grafo uma única vez e reutiliza entre requisições.
let graphPromise: Promise<CompiledStateGraph<any, any, any>> | null = null;

export function getGraph() {
  if (!graphPromise) graphPromise = buildGraph();
  return graphPromise;
}
