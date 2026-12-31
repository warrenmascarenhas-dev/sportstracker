import { gameAccess } from "@/features/games/api";
import { gameState } from "@/features/games/server";

export async function GET(_req: Request, { params }: { params: Promise<{ game: string }> }) {
  const { error, game, ctx } = await gameAccess((await params).game);
  if (error) return error;
  return Response.json(await gameState(ctx, game), { headers: { "Cache-Control": "no-store" } });
}
