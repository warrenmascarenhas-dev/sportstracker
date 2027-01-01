import { notFound } from "next/navigation";
import { goalieSet, loadEvents, loadGame, rosterPlayers } from "@/features/games/server";
import { Momentum } from "@/features/games/Momentum";
import { periodName } from "@/features/games/types";
import { requireTeam } from "@/lib/context";
import { computeGame, LOCATIONS, momentum, pct } from "@/sports/hockey/stats";

export default async function Dashboard({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game: gameId } = await params;
  await requireTeam(team, "game.dashboard");
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const players = await rosterPlayers(game.season_id);
  const events = await loadEvents(gameId);
  const s = computeGame(events, game.lineup, goalieSet(players));
  const name = (id?: string) => players.find((p) => p.id === id)?.name ?? "Unknown";
  const faceoffs = s.events.filter((e) => e.type === "faceoff");
  const wins = faceoffs.filter((e) => e.details.outcome === "win").length;
  const losses = faceoffs.filter((e) => e.details.outcome === "loss").length;
  const periods = Object.entries(s.periods);
  const sp = s.special;
  const tile = (title: string, value: string, children: React.ReactNode) => (
    <details className="card">
      <summary className="cursor-pointer"><span className="muted">{title}</span><span className="block text-2xl font-semibold tabular-nums">{value}</span></summary>
      <div className="mt-2 overflow-x-auto text-sm">{children}</div>
    </details>
  );
  const rows = (head: string[], body: (string | number)[][]) => (
    <table className="table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
  const count = (list: typeof faceoffs) => [list.filter((e) => e.details.outcome === "win").length, list.filter((e) => e.details.outcome === "loss").length, list.filter((e) => e.details.outcome === "draw").length];
  return (
    <>
      <h1>Dashboard: vs {game.opponent}</h1>
      <p className="muted">Select a tile for details.</p>
      <Momentum {...momentum(events, Date.now(), game.stage === "ended" || game.stage === "locked")} />
      <div className="grid gap-3 sm:grid-cols-2">
        {tile("Shots for / against", `${s.shots.us} / ${s.shots.them}`, <>
          {rows(["Period", "For", "Against"], periods.map(([p, v]) => [periodName(Number(p)), v.shotsUs, v.shotsThem]))}
          {rows(["Goalie", "Shots", "Goals"], Object.entries(s.goalies).map(([id, g]) => [name(id), g.shotsAgainst, g.goalsAgainst]))}
        </>)}
        {tile("Powerplay", `${sp.ppGoals} / ${sp.ppOpportunities}`, <p>{sp.ppOpportunities} opportunities, {sp.ppGoals} goals, {pct(sp.ppGoals, sp.ppOpportunities) ?? "–"}% success</p>)}
        {tile("Times shorthanded", `${sp.timesShorthanded}`, <p>Goals for: {sp.shGoalsFor}. Goals against: {sp.shGoalsAgainst}.</p>)}
        {tile("Goals for / against", `${s.score.us} / ${s.score.them}`, rows(["Period", "Goal", "Assists", "On ice", "Type"],
          s.events.filter((e) => e.type === "goal").map((e) => [
            e.period,
            e.side === "us" ? name(e.players.find((p) => p.role === "scorer")?.playerId) : game.opponent,
            e.players.filter((p) => p.role.startsWith("assist")).map((p) => name(p.playerId)).join(", "),
            e.players.filter((p) => p.role === "on_ice").map((p) => name(p.playerId).split(" ").at(-1)).join(", "),
            e.strength ?? "full",
          ])))}
        {tile("Faceoffs", `${pct(wins, wins + losses) ?? "–"}%`, <>
          {rows(["Player", "W", "L", "D"], Object.entries(s.skaters).filter(([, v]) => v.fow + v.fol + v.fod).map(([id, v]) => [name(id), v.fow, v.fol, v.fod]))}
          {rows(["Line", "W", "L", "D"], (game.lineup?.lines ?? []).map((l, i) => [`Line ${i + 1}`, ...count(faceoffs.filter((e) => l.includes(e.players[0]?.playerId)))]))}
          {rows(["Zone", "W", "L", "D"], LOCATIONS.map(([k, label]) => [label, ...count(faceoffs.filter((e) => e.details.location === k))]).filter((r) => r.slice(1).some(Boolean)))}
        </>)}
        {tile("Lines and D pairs", `${s.units.length}`, rows(["Players", "GF", "GA"], s.units.map((u) => [u.players.map((id) => name(id).split(" ").at(-1)).join(", "), u.goalsFor, u.goalsAgainst])))}
      </div>
    </>
  );
}
