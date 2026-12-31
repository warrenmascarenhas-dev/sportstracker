import Link from "next/link";
import { Flash, type Search } from "@/components/ui";
import { playedGames } from "@/features/stats";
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
  const row = (g: Game, right: string, view = "") => (
    <Link key={g.id} href={`/t/${team}/games/${g.id}${view}`} className="card flex justify-between gap-2">
      <span><span className="font-medium">{g.home_away === "home" ? "vs" : "@"} {g.opponent}</span><span className="muted block">{fmtDateTime(g.starts_at, tz)}</span></span>
      <span className="font-medium capitalize tabular-nums">{right}</span>
    </Link>
  );
  return (
    <>
      <h1>Games</h1>
      <Flash error={error} />
      <Link className="link" href={`/t/${team}/prep`}>Game prep for the next opponent</Link>
      {open.map((g) => row(g, g.stage === "scheduled" ? "" : g.stage))}
      <h2>Finished</h2>
      {played.map((g) => row(g, `${g.result} ${g.score.us}–${g.score.them}`, "/roster"))}
      {!played.length && <p className="card">No finished games yet.</p>}
    </>
  );
}
