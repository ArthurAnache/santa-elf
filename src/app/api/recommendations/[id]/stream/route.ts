// SSE stream of the recommendation engine (member B, src/recommendation).
// Events, as the engine defines them: `progress`, `explication`, `resultat`, `erreur`.
// Each frame's data is the JSON of the event.
import { formatSse, recommendEvents, RecommendationError } from "@/recommendation/index";
import { getRecipient } from "@/recipients/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipient = getRecipient((await params).id);
  if (!recipient) return Response.json({ erreur: "Destinataire inconnu" }, { status: 404 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (frame: string) => controller.enqueue(encoder.encode(frame));
      try {
        // req.signal: the engine stops its Grok calls when the browser closes the stream.
        for await (const event of recommendEvents(recipient, { signal: req.signal })) send(formatSse(event));
      } catch (e) {
        // The engine already sent `erreur` for a RecommendationError.
        if (!(e instanceof RecommendationError)) {
          console.error("[recommendations] stream failed", (e as Error).name);
          try {
            send(formatSse({ type: "erreur", message: "La recommandation a échoué." }));
          } catch {}
        }
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
