import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { loadEvents, loadGame } from "@/features/games/server";
import { gameRosterRows } from "@/features/roster/server";
import { RosterTable } from "@/features/roster/RosterTable";
import { teamContext } from "@/lib/context";
import { fmtDateTime } from "@/lib/time";
import { computeGame, gameResult } from "@/sports/hockey/stats";

export default async function GameRoster({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game: gameId } = await params;
  const ctx = await teamContext(team);
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const gamePage = `/t/${team}/games/${gameId}`;
  // Only finished games have a roster view; anything else goes to the game itself.
  if (game.stage !== "ended" && game.stage !== "locked") redirect(gamePage);
  const stats = computeGame(await loadEvents(gameId), game.lineup);
  return (
    <>
      <h1>Roster: {game.home_away === "home" ? "vs" : "@"} {game.opponent}</h1>
      <p className="muted">{fmtDateTime(game.starts_at, ctx.team.time_zone)} · {gameResult(stats.score, stats.overtime, game.shootout_winner)} {stats.score.us}–{stats.score.them}</p>
      <p className="muted">Stats from this game only.{game.stage === "ended" && " Not yet submitted, so they aren't in the season totals."}</p>
      <div className="flex gap-4">
        <Link className="link" href={gamePage}>Game summary</Link>
        <Link className="link" href={`/t/${team}/roster`}>Season roster</Link>
      </div>
      <RosterTable rows={await gameRosterRows(ctx, game)} columns={[...ctx.visible].filter((k) => k !== "attendancePct")} base={`/t/${team}`} singleGame />
    </>
  );
}
