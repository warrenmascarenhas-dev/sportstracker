import { GoalsTracker } from "@/features/games/client/GoalsTracker";
import { teamContext } from "@/lib/context";

export default async function Page({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game } = await params;
  const ctx = await teamContext(team);
  // Who may record is decided by the server when the game loads and again for every entry.
  return <GoalsTracker gameId={game} userId={ctx.user.id} teamId={team} base={`/t/${team}/games/${game}`} />;
}
