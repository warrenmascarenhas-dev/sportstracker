import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OwnStatsNote, ResultBadge } from "@/components/ui";
import { loadEvents, loadGame } from "@/features/games/server";
import { gameRosterRows } from "@/features/roster/server";
import { FaceoffTable } from "@/features/roster/FaceoffTable";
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
  const rows = await gameRosterRows(ctx, game);
  return (
    <>
      <div className="scoreboard flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl">Roster: {game.home_away === "home" ? "vs" : "@"} {game.opponent}</h1>
          <p className="muted mt-1">{fmtDateTime(game.starts_at, ctx.team.time_zone)}</p>
        </div>
        <p className="flex items-center gap-3 text-4xl font-bold whitespace-nowrap tabular-nums"><ResultBadge result={gameResult(stats.score, stats.overtime, game.shootout_winner)} />{stats.score.us}–{stats.score.them}</p>
      </div>
      <p className="muted">Stats from this game only.{game.stage === "ended" && " Not yet submitted, so they aren't in the season totals."}</p>
      <div className="flex gap-4">
        <Link className="link" href={gamePage}>Game summary</Link>
        <Link className="link" href={`/t/${team}/roster`}>Season roster</Link>
      </div>
      {ctx.ownStatsOnly && <OwnStatsNote linked={ctx.playerIds.length > 0} />}
      <RosterTable rows={rows} columns={[...ctx.visible].filter((k) => k !== "attendancePct")} base={`/t/${team}`} singleGame />
      {ctx.visible.has("faceoffPct") && <FaceoffTable rows={rows} base={`/t/${team}`} ownOnly={ctx.ownStatsOnly} />}
    </>
  );
}
