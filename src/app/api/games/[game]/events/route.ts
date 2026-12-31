import { gameAccess } from "@/features/games/api";
import { publish } from "@/features/games/live";
import { applyOps, opsSchema } from "@/features/games/server";

export async function POST(req: Request, { params }: { params: Promise<{ game: string }> }) {
  // Only accept requests made by this site's own pages.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return Response.json({ error: "Refused." }, { status: 403 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Refused." }, { status: 415 });
  const { error, game, ctx } = await gameAccess((await params).game);
  if (error) return error;
  const body = opsSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request." }, { status: 400 });
  const results = await applyOps(ctx, game.id, body.data.ops);
  publish(game.id);
  return Response.json({ results });
}
