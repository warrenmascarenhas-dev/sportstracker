"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { TrackStat } from "@/lib/permissions";
import type { GameEvent } from "@/sports/hockey/stats";
import { periodName, type GameView } from "../types";
import type { GameHook } from "./useGame";

export function playerLabel(view: GameView, id: string) {
  const p = view.players.find((x) => x.id === id);
  return p ? `${p.number != null ? `#${p.number} ` : ""}${p.name}` : "Unknown";
}

/** Saves this page so it opens without signal. Only works in the built app. */
function useOfflineReady(loaded: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loaded || !("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    (async () => {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const cache = await caches.open("tracker-v1");
      const assets = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("/_next/static/"));
      await cache.addAll([location.pathname, ...new Set(assets)]);
      setReady(true);
    })().catch(() => setReady(false));
  }, [loaded]);
  return ready;
}

export function TrackerShell({ game, stat, base, children }: { game: GameHook; stat: TrackStat; base: string; children: ReactNode }) {
  const { view, waiting, rejected, dismiss, problem, stats } = game;
  const ready = useOfflineReady(!!view);
  if (!view) return <p className="muted">{problem || "Loading…"}</p>;
  if (!view.can[stat]) {
    const closed = view.game.stage === "ended" || view.game.stage === "locked";
    return (
      <p className="card">
        {closed ? "The game has ended. Tracking is closed." : `You can't record ${stat} for this game${view.game.stage === "scheduled" ? " until tracking starts" : ""}.`}
        {waiting > 0 && ` ${waiting} earlier entries are still waiting to send.`} <Link className="link" href={base}>Game page</Link>
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["goals", "shots", "faceoffs"] as const).filter((s) => view.can[s]).map((s) => (
          <Link key={s} href={`${base}/${s}`} prefetch={false} className={`btn flex-1 capitalize ${s === stat ? "btn-primary" : ""}`}>{s}</Link>
        ))}
        <Link href={base} className="btn">Game</Link>
      </div>
      <div className="scoreboard flex items-center justify-between gap-3 py-4">
        <div>
          <div className="text-3xl font-bold tabular-nums">{stats.score.us} – {stats.score.them}</div>
          <div className="muted">vs {view.game.opponent} · {view.game.stage === "live" ? periodName(stats.period) : "Game ended"}</div>
        </div>
        <div className="text-right text-sm" role="status">
          <div className={`font-semibold ${waiting || rejected.length ? "text-amber-300" : "text-emerald-300"}`}>
            {rejected.length ? `${rejected.length} couldn't be saved` : waiting ? `${waiting} waiting to send` : "All saved"}
          </div>
          {ready && <div className="muted">Ready for offline</div>}
        </div>
      </div>
      {problem && <p className="error">{problem}</p>}
      {rejected.map((r) => (
        <p key={r.seq} className="error flex justify-between gap-2">
          <span>{r.held ? "Waiting for an Owner or Admin: the game is locked." : r.rejected}</span>
          <button className="underline" onClick={() => dismiss(r.seq!)}>Dismiss</button>
        </p>
      ))}
      {children}
    </div>
  );
}

/** Locked games need a reason and a period for each correction. */
export function useCorrection(view: GameView | null) {
  const [reason, setReason] = useState("");
  const [period, setPeriod] = useState(1);
  const locked = view?.game.stage === "ended" || view?.game.stage === "locked";
  const field = locked ? (
    <div className="card space-y-2">
      <p className="font-medium">This game has ended. You're making a correction.</p>
      <label className="label">Reason<input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <label className="label">Period
        <select className="input" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
          {[1, 2, 3, 4].map((p) => <option key={p} value={p}>{periodName(p)}</option>)}
        </select>
      </label>
    </div>
  ) : null;
  return {
    field,
    ready: !locked || reason.trim().length > 0,
    reason: locked ? reason.trim() : undefined,
    extra: (locked ? { periodOverride: period } : {}) as Partial<GameEvent>,
  };
}

/** The last thing this person entered on this page. */
export function lastMine(game: GameHook, types: GameEvent["type"][]) {
  return [...game.stats.events].reverse().find((e) => e.recordedBy === game.view?.userId && types.includes(e.type));
}

export function Toggle<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value === v} className={`btn flex-1 ${value === v ? "btn-primary" : ""}`} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}
