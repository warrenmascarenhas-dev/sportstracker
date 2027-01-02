import { gameAccess } from "@/features/games/api";
import { subscribe } from "@/features/games/live";

export const dynamic = "force-dynamic";
/** Vercel cuts the connection after this many seconds and logs an error. */
export const maxDuration = 300;
/** So we end it first. The browser then connects again by itself and fetches anything it missed. */
const CLOSE_AFTER = 270_000;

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
      const end = setTimeout(() => { close(); try { controller.close(); } catch { /* already closed */ } }, CLOSE_AFTER);
      close = () => { unsubscribe(); clearInterval(heartbeat); clearTimeout(end); };
      req.signal.addEventListener("abort", close);
      send("retry: 3000\n\n");
    },
    cancel: () => close(),
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
