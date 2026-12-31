import { FaceoffsTracker } from "@/features/games/client/FaceoffsTracker";
import { teamContext } from "@/lib/context";

export default async function Page({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game } = await params;
  const ctx = await teamContext(team);
  // Who may record is decided by the server when the game loads and again for every entry.
  return <FaceoffsTracker gameId={game} userId={ctx.user.id} base={`/t/${team}/games/${game}`} />;
}
