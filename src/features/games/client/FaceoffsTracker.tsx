"use client";

import { useState } from "react";
import { LOCATIONS, pct } from "@/sports/hockey/stats";
import { TrackerShell, Toggle, lastMine, playerLabel, useCorrection } from "./shared";
import { useGame } from "./useGame";

export function FaceoffsTracker({ gameId, userId, base }: { gameId: string; userId: string; base: string }) {
  const game = useGame(gameId, userId);
  const { view, stats, add, push } = game;
  const correction = useCorrection(view);
  const [player, setPlayer] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"win" | "loss" | "draw" | null>(null);
  const [filter, setFilter] = useState<"all" | "C" | "LW" | "RW" | "D">("all");
  const [line, setLine] = useState("");

  const skaters = (view?.players ?? [])
    .filter((p) => p.position !== "G" && (!view?.lineup || view.lineup.dressed.includes(p.id)))
    .filter((p) => filter === "all" || p.position === filter)
    .filter((p) => line === "" || view?.lineup?.lines[Number(line)]?.includes(p.id))
    .sort((a, b) => Number(b.position === "C") - Number(a.position === "C"));
  const last = lastMine(game, ["faceoff"]);
  const mine = player ? stats.skaters[player] : undefined;

  async function submit() {
    if (!player || !outcome) return;
    await add({ type: "faceoff", players: [{ playerId: player, role: "faceoff" }], details: { outcome, location }, ...correction.extra }, correction.reason);
    setOutcome(null); // the player stays selected for the next one
    setLocation(null);
  }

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
      <div className="card space-y-2">
        <p className="font-medium">3. Outcome</p>
        <Toggle options={[["win", "Win"], ["loss", "Lose"], ["draw", "Draw"]]} value={outcome} onChange={setOutcome} />
      </div>
      <button className="btn btn-primary w-full" disabled={!player || !outcome || !correction.ready} onClick={submit}>Submit faceoff</button>
      <button className="btn w-full" disabled={!last || !correction.ready}
        onClick={() => last && push({ op: "void", id: last.id, reason: correction.reason })}>Undo my last faceoff</button>
    </TrackerShell>
  );
}
