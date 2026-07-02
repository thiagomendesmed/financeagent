import { streamAgent, type ChatMessage } from "agent";

// LangChain/LangGraph precisam do runtime Node (não Edge).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let messages: ChatMessage[];
  try {
    const body = (await req.json()) as { messages?: ChatMessage[] };
    messages = body.messages ?? [];
  } catch {
    return new Response("JSON inválido.", { status: 400 });
  }

  if (messages.length === 0) {
    return new Response("Envie ao menos uma mensagem.", { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const token of streamAgent(messages)) {
          controller.enqueue(encoder.encode(token));
        }
      } catch (err) {
        console.error("[api/chat] erro:", err);
        controller.enqueue(
          encoder.encode("\n\nDesculpe, ocorreu um erro ao processar sua mensagem."),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
