"use client";

import Link from "next/link";
import { Momentum } from "../Momentum";
import { fmtDateTime } from "@/lib/time";
import { cancelStart } from "../actions";
import { periodName } from "../types";
import { LiveRoster } from "./LiveRoster";
import { PeriodControls } from "./PeriodControls";
import { useGame } from "./useGame";

export function LiveGame({ gameId, userId, base }: { gameId: string; userId: string; base: string }) {
  const tracker = useGame(gameId, userId);
  const { view, problem } = tracker;
  if (!view) return <p className="muted">{problem || "Loading…"}</p>;
  const { game, summary } = view;
  const stage = { scheduled: "Not started", live: periodName(summary.period), ended: "Game ended, not yet submitted", locked: "Final" }[game.stage];
  const allowed = (["goals", "faceoffs", "shots"] as const).filter((s) => view.can[s]);
  const closed = game.stage === "ended" || game.stage === "locked";
  const buttons = closed ? [] : allowed;
  const recorded = tracker.events.some((e) => ["goal", "shot", "faceoff", "penalty"].includes(e.type));
  return (
    <div className="space-y-4">
      <div className="scoreboard rink py-7 text-center">
        <p className="muted">{fmtDateTime(new Date(game.startsAt), game.timeZone)} · {game.homeAway === "home" ? "Home" : "Away"}{game.location && ` · ${game.location}`}</p>
        <div className="my-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <span className="font-semibold text-balance sm:text-xl">{game.teamName}</span>
          <span className="text-5xl font-bold tracking-tight whitespace-nowrap tabular-nums sm:text-6xl">{summary.score.us} – {summary.score.them}</span>
          <span className="font-semibold text-balance sm:text-xl">{game.opponent}</span>
        </div>
        <p className="flex items-center justify-center gap-2 font-semibold">{game.stage === "live" && <span className="live-dot" aria-hidden="true" />}{stage}{game.shootoutWinner && ` · Shootout won by ${game.shootoutWinner === "us" ? game.teamName : game.opponent}`}</p>
        <p className="muted">Shots {summary.shots.us} – {summary.shots.them}</p>
      </div>
      {buttons.length > 0 && (
        <div className="flex gap-2">
          {buttons.map((s) => <Link key={s} href={`${base}/${s}`} prefetch={false} className="btn btn-primary flex-1">{{ goals: "Goal", shots: "Shot", faceoffs: "Faceoff" }[s]}</Link>)}
        </div>
      )}
      <PeriodControls game={tracker} teamId={game.teamId} gameId={gameId} />
      {view.can.cancelStart && !recorded && (
        <form action={cancelStart.bind(null, game.teamId, gameId)} className="card space-y-2"
          onSubmit={(e) => { if (!confirm("Cancel the start? The game goes back to not started.")) e.preventDefault(); }}>
          <p>Started by accident? You can cancel until something is recorded.</p>
          <button className="btn w-full">Cancel start</button>
        </form>
      )}
      {closed && allowed.length > 0 && <Link href={`${base}/goals`} prefetch={false} className="link block text-sm">Correct stats (needs a reason)</Link>}
      <LiveRoster rows={view.roster ?? []} live={game.stage === "live"} shots={summary.shots} teamBase={`/t/${game.teamId}`} />
      {game.stage !== "scheduled" && <Momentum points={summary.momentum} milestones={summary.milestones ?? []} />}
      {summary.feed.length > 0 && (
        <ul className="card divide-y divide-line">
          {summary.feed.map((f) => (
            <li key={f.id} className="py-2">
              <span className="badge mr-2">P{f.period}</span><span className={f.text.startsWith("GOAL") ? "font-semibold" : ""}>{f.text}</span>
              {f.sub && <div className="muted">{f.sub}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
