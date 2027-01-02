"use client";

import { useState } from "react";
import { LOCATIONS, pct } from "@/sports/hockey/stats";
import { TrackerShell, Toggle, lastMine, playerLabel, useCorrection } from "./shared";
import { useGame } from "./useGame";

const OUTCOMES = [["win", "Win"], ["loss", "Lose"], ["draw", "Draw"]] as const;

export function FaceoffsTracker({ gameId, userId, base }: { gameId: string; userId: string; base: string }) {
  const game = useGame(gameId, userId);
  const { view, stats, add, push } = game;
  const correction = useCorrection(view);
  const [player, setPlayer] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "C" | "LW" | "RW" | "D">("all");
  const [line, setLine] = useState("");

  const skaters = (view?.players ?? [])
    .filter((p) => p.position !== "G" && (!view?.lineup || view.lineup.dressed.includes(p.id)))
    .filter((p) => filter === "all" || p.position === filter)
    .filter((p) => line === "" || view?.lineup?.lines[Number(line)]?.includes(p.id))
    .sort((a, b) => Number(b.position === "C") - Number(a.position === "C"));
  const last = lastMine(game, ["faceoff"]);
  const mine = player ? stats.skaters[player] : undefined;

  // Tapping the outcome saves. The player stays selected for the next one.
  async function save(outcome: "win" | "loss" | "draw") {
    if (!player) return;
    setLocation(null);
    await add({ type: "faceoff", players: [{ playerId: player, role: "faceoff" }], details: { outcome, location }, ...correction.extra }, correction.reason);
  }

  const lastPlayer = last?.players.find((p) => p.role === "faceoff")?.playerId;
  const lastText = view && last && [
    lastPlayer && playerLabel(view, lastPlayer),
    OUTCOMES.find(([key]) => key === last.details.outcome)?.[1],
    LOCATIONS.find(([key]) => key === last.details.location)?.[1],
  ].filter(Boolean).join(" · ");

  return (
    <TrackerShell game={game} stat="faceoffs" base={base}>
      {correction.field}
      <div className="card space-y-2">
        <p className="font-medium">1. Player</p>
        <Toggle options={[["all", "All"], ["C", "C"], ["LW", "LW"], ["RW", "RW"], ["D", "D"]]} value={filter} onChange={setFilter} />
        {view?.lineup && (
          <select aria-label="Filter by line" className="input" value={line} onChange={(e) => setLine(e.target.value)}>
            <option value="">All lines</option>
            {view.lineup.lines.map((_, i) => <option key={i} value={i}>Line {i + 1}</option>)}
          </select>
        )}
        <div className="grid grid-cols-2 gap-2">
          {skaters.map((p) => (
            <button key={p.id} aria-pressed={player === p.id} className={`btn justify-start ${player === p.id ? "btn-primary" : ""}`} onClick={() => setPlayer(p.id)}>
              {view && playerLabel(view, p.id)} <span className="opacity-60">{p.position}</span>
            </button>
          ))}
        </div>
        {mine && <p className="muted">This game: {mine.fow} won, {mine.fol} lost, {mine.fod} drawn ({pct(mine.fow, mine.fow + mine.fol) ?? "–"}%)</p>}
      </div>
      <div className="card space-y-2">
        <p className="font-medium">2. Location (optional). We're attacking upward.</p>
        <div className="grid grid-cols-2 gap-2">
          {LOCATIONS.map(([key, label]) => (
            <button key={key} aria-pressed={location === key}
              className={`btn text-sm ${key === "center" ? "col-span-2" : ""} ${location === key ? "btn-primary" : ""}`}
              onClick={() => setLocation(location === key ? null : key)}>{label}</button>
          ))}
        </div>
      </div>
      {/* Stays at the bottom of the screen, above the phone menu, so saving and undoing never need scrolling. */}
      <div className="card sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 space-y-2 shadow-xl wide:bottom-3">
        <p className="font-medium">3. Outcome <span className="muted font-normal">{player && view ? `saves for ${playerLabel(view, player)}` : "choose a player first"}</span></p>
        <div className="flex gap-2">
          {OUTCOMES.map(([key, label]) => (
            <button key={key} type="button" className="btn btn-primary flex-1" disabled={!player || !correction.ready} onClick={() => save(key)}>{label}</button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="muted" role="status">{lastText ? `Last: ${lastText}` : "Nothing entered yet"}</p>
          <button type="button" className="btn btn-small shrink-0" disabled={!last || !correction.ready}
            onClick={() => last && push({ op: "void", id: last.id, reason: correction.reason })}>Undo last</button>
        </div>
      </div>
    </TrackerShell>
  );
}
