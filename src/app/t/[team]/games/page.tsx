import Link from "next/link";
import { Flash, ResultBadge, type Search } from "@/components/ui";
import { playedGames, type PlayedGame } from "@/features/stats";
import { GAME_SELECT, type Game } from "@/features/games/server";
import { teamContext } from "@/lib/context";
import { q } from "@/lib/db";
import { fmtDateTime } from "@/lib/time";

export default async function Games({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const { error } = await searchParams;
  const ctx = await teamContext(team);
  const tz = ctx.team.time_zone;
  const open = await q<Game>(`${GAME_SELECT} where g.team_id = $1 and g.stage <> 'locked' and e.status = 'scheduled' order by e.starts_at`, [team]);
  const played = await playedGames(ctx.season.id);
  const row = (g: Game, done?: PlayedGame) => (
    <Link key={g.id} href={`/t/${team}/games/${g.id}${done ? "/roster" : ""}`} className="card flex items-center gap-4">
      {done && <ResultBadge result={done.result} />}
      <span className="min-w-0 flex-1"><span className="font-semibold">{g.home_away === "home" ? "vs" : "@"} {g.opponent}</span><span className="muted block">{fmtDateTime(g.starts_at, tz)}</span></span>
      {done && <span className="text-2xl font-bold tabular-nums">{done.score.us}–{done.score.them}</span>}
      {!done && g.stage !== "scheduled" && <span className="badge capitalize">{g.stage}</span>}
    </Link>
  );
  return (
    <>
      <h1>Games</h1>
      <Flash error={error} />
      <Link className="link" href={`/t/${team}/prep`}>Game prep for the next opponent</Link>
      {open.map((g) => row(g))}
      <h2 className="pt-2">Finished</h2>
      {played.map((g) => row(g, g))}
      {!played.length && <p className="card">No finished games yet.</p>}
    </>
  );
}
