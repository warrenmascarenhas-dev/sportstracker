import { getUser } from "@/lib/auth";
import { loadAccess } from "@/lib/context";
import { loadGame } from "./server";

/** Signed-in team members only. */
export async function gameAccess(gameId: string) {
  const user = await getUser();
  if (!user) return { error: Response.json({ error: "Sign in again." }, { status: 401 }) };
  const game = await loadGame(gameId);
  const ctx = game && (await loadAccess(user, game.team_id));
  if (!game || !ctx) return { error: Response.json({ error: "Not found." }, { status: 404 }) };
  return { game, ctx };
}
