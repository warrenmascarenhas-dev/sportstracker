import { gameAccess } from "@/features/games/api";
import { subscribe } from "@/features/games/live";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ game: string }> }) {
  const { error, game } = await gameAccess((await params).game);
  if (error) return error;
  const encoder = new TextEncoder();
  let close = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (text: string) => { try { controller.enqueue(encoder.encode(text)); } catch { close(); } };
      const unsubscribe = subscribe(game.id, () => send("data: changed\n\n"));
      const heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
      close = () => { unsubscribe(); clearInterval(heartbeat); };
      req.signal.addEventListener("abort", close);
      send("retry: 3000\n\n");
    },
    cancel: () => close(),
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
