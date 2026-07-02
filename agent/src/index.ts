import { AIMessage, HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { getGraph } from "./graph";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function toLangChain(messages: ChatMessage[]): BaseMessage[] {
  return messages.map((m) =>
    m.role === "user" ? new HumanMessage(m.content) : new AIMessage(m.content),
  );
}

/**
 * Roda o agente e faz stream apenas dos tokens de texto da resposta final
 * (ignora as mensagens internas de tool-call). Use em route handlers para
 * repassar ao frontend.
 */
export async function* streamAgent(
  messages: ChatMessage[],
): AsyncGenerator<string> {
  const graph = await getGraph();

  const stream = await graph.stream(
    { messages: toLangChain(messages) },
    { streamMode: "messages" },
  );

  for await (const [chunk, metadata] of stream as AsyncIterable<
    [BaseMessage, { langgraph_node?: string }]
  >) {
    // Só emite texto produzido pelo node do modelo (não pelos tool results).
    if (metadata?.langgraph_node !== "callModel") continue;
    const text = typeof chunk.content === "string" ? chunk.content : "";
    if (text) yield text;
  }
}

/** Variante sem stream: retorna a resposta final completa. */
export async function runAgent(messages: ChatMessage[]): Promise<string> {
  const graph = await getGraph();
  const result = await graph.invoke({ messages: toLangChain(messages) });
  const last = result.messages[result.messages.length - 1];
  return typeof last?.content === "string" ? last.content : "";
}
