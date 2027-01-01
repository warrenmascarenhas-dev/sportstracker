"use client";

import { TrackerShell, lastMine, playerLabel, useCorrection } from "./shared";
import { useGame } from "./useGame";

export function ShotsTracker({ gameId, userId, base }: { gameId: string; userId: string; base: string }) {
  const game = useGame(gameId, userId);
  const { view, stats, add, push } = game;
  const correction = useCorrection(view);
  const changes = stats.events.filter((e) => e.type === "goalie_change");
  const goalieId = changes.at(-1)?.details.goalieId ?? null;
  const goalie = goalieId ? stats.goalies[goalieId] : undefined;
  const last = lastMine(game, ["shot"]);
  const keepers = view?.players.filter((p) => p.position === "G" && (!view.lineup || view.lineup.dressed.includes(p.id))) ?? [];

  const shot = (side: "us" | "them") => add({ type: "shot", side, ...correction.extra }, correction.reason);

  return (
    <TrackerShell game={game} stat="shots" base={base}>
      {correction.field}
      <p className="muted">Goals count as shots automatically. Don't tap a shot for a goal.</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-primary h-32 flex-col text-xl" disabled={!correction.ready} onClick={() => shot("us")}>
          Shot for<span className="text-3xl tabular-nums">{stats.shots.us}</span>
        </button>
        <button className="btn btn-them h-32 flex-col text-xl" disabled={!correction.ready} onClick={() => shot("them")}>
          Shot against<span className="text-3xl tabular-nums">{stats.shots.them}</span>
        </button>
      </div>
      <button className="btn w-full" disabled={!last || !correction.ready}
        onClick={() => last && push({ op: "void", id: last.id, reason: correction.reason })}>
        Undo my last shot{last ? ` (${last.side === "us" ? "for" : "against"})` : ""}
      </button>
      <div className="card space-y-2">
        <p className="font-medium">In net: {goalieId && view ? playerLabel(view, goalieId) : "Empty net"}</p>
        {goalie && <p className="muted">Shots against: {goalie.shotsAgainst} · Goals against: {goalie.goalsAgainst}</p>}
        <label className="label">Change goalie
          <select className="input" value={goalieId ?? ""} disabled={!correction.ready}
            onChange={(e) => add({ type: "goalie_change", details: { goalieId: e.target.value || null }, ...correction.extra }, correction.reason)}>
            {keepers.map((p) => <option key={p.id} value={p.id}>{view && playerLabel(view, p.id)}</option>)}
            <option value="">Empty net</option>
          </select>
        </label>
      </div>
    </TrackerShell>
  );
}
