import { AIMessage, SystemMessage } from "@langchain/core/messages";
import type { Runnable } from "@langchain/core/runnables";
import type { BaseMessage } from "@langchain/core/messages";
import { END } from "@langchain/langgraph";
import { systemPrompt } from "./prompts";

interface GraphState {
  messages: BaseMessage[];
}

/**
 * Node `callModel`: injeta o system prompt e invoca o LLM (com as tools já bindadas).
 * Retorna a mensagem do assistente para ser concatenada ao estado.
 */
export function makeCallModel(model: Runnable) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const today = new Date().toISOString().slice(0, 10);
    const messages = [new SystemMessage(systemPrompt(today)), ...state.messages];
    const response = await model.invoke(messages);
    return { messages: [response] };
  };
}

/**
 * Conditional edge: se a última mensagem do assistente pediu tool(s), vai para `tools`;
 * senão, encerra.
 */
export function shouldContinue(state: GraphState): "tools" | typeof END {
  const last = state.messages[state.messages.length - 1] as AIMessage;
  return last?.tool_calls && last.tool_calls.length > 0 ? "tools" : END;
}
