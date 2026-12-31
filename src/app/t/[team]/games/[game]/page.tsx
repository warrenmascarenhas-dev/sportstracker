import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, type Search } from "@/components/ui";
import { lockGame, reviewHeld } from "@/features/games/actions";
import { LiveGame } from "@/features/games/client/LiveGame";
import { goalieSet, loadEvents, loadGame, rosterPlayers } from "@/features/games/server";
import { periodName } from "@/features/games/types";
import { teamContext } from "@/lib/context";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { computeGame } from "@/sports/hockey/stats";

export default async function GamePage({ params, searchParams }: { params: Promise<{ team: string; game: string }>; searchParams: Search }) {
  const { team, game: gameId } = await params;
  const { error } = await searchParams;
  const ctx = await teamContext(team);
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const base = `/t/${team}/games/${gameId}`;
  const locker = can(ctx.roles, "game.lock");
  const stats = computeGame(await loadEvents(gameId), game.lineup, goalieSet(await rosterPlayers(game.season_id)));
  const held = locker ? await q<{ id: string; type: string; side: string | null; who: string }>(
    "select e.id, e.type, e.side, u.display_name as who from game_event e join users u on u.id = e.recorded_by where e.game_id = $1 and e.held", [gameId]) : [];
  const log = locker ? await q<{ action: string; reason: string; who: string; created_at: Date }>(
    "select l.action, l.reason, u.display_name as who, l.created_at from change_log l join users u on u.id = l.user_id where l.game_id = $1 order by l.created_at desc", [gameId]) : [];
  const incomplete = stats.events.filter((e) => e.type === "goal" && e.needsDetails).length;
  const periods = Object.entries(stats.periods);
  return (
    <>
      <Flash error={error} />
      <LiveGame gameId={gameId} userId={ctx.user.id} base={base} />
      {periods.length > 0 && game.stage !== "scheduled" && game.stage !== "live" && (
        <div className="card overflow-x-auto">
          <h2>By period</h2>
          <table className="table">
            <thead><tr><th></th>{periods.map(([p]) => <th key={p}>{periodName(Number(p))}</th>)}</tr></thead>
            <tbody>
              <tr><td>Score</td>{periods.map(([p, v]) => <td key={p}>{v.us}–{v.them}</td>)}</tr>
              <tr><td>Shots</td>{periods.map(([p, v]) => <td key={p}>{v.shotsUs}–{v.shotsThem}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {can(ctx.roles, "game.setup") && game.stage !== "locked" && <Link className="btn flex-1" href={`${base}/setup`}>{game.stage === "scheduled" ? "Lineup and start" : "Lineup"}</Link>}
        {can(ctx.roles, "game.dashboard") && <Link className="btn flex-1" href={`${base}/dashboard`}>Dashboard</Link>}
        {can(ctx.roles, "game.notes") && <Link className="btn flex-1" href={`${base}/notes`}>Game notes</Link>}
      </div>
      {locker && game.stage === "ended" && (
        <form action={lockGame.bind(null, team, gameId)} className="card space-y-2">
          <h2>Lock the game</h2>
          <p>{incomplete ? `${incomplete} goal(s) still need details.` : "All goals have details."} {game.lineup?.dressed.length ? "" : "No lineup was set."}</p>
          <p className="muted">Locking adds these stats to season totals. Corrections afterwards need a reason.</p>
          <button className="btn btn-primary w-full">Lock the game</button>
        </form>
      )}
      {held.length > 0 && (
        <div className="card space-y-2">
          <h2>Late entries waiting</h2>
          {held.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-2">
              <span>{h.type.replace("_", " ")} {h.side ?? ""} by {h.who}</span>
              <span className="flex gap-2">
                <form action={reviewHeld.bind(null, team, gameId, h.id, true)}><button className="btn btn-small">Accept</button></form>
                <form action={reviewHeld.bind(null, team, gameId, h.id, false)}><button className="btn btn-small">Reject</button></form>
              </span>
            </div>
          ))}
        </div>
      )}
      {log.length > 0 && (
        <div className="card">
          <h2>Change history</h2>
          {log.map((l, i) => <p key={i} className="text-sm">{l.who}: {l.action}{l.reason && ` (${l.reason})`}</p>)}
        </div>
      )}
    </>
  );
}
