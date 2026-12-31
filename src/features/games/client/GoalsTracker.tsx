"use client";

import { useState } from "react";
import { finishGame } from "../actions";
import type { GameEvent, Side, Strength } from "@/sports/hockey/stats";
import { periodName } from "../types";
import { TrackerShell, Toggle, lastMine, playerLabel, useCorrection } from "./shared";
import { useGame } from "./useGame";

interface Draft { side: Side; editing?: GameEvent; scorer: string; assist1: string; assist2: string; onIce: string[]; strength: Strength }
const blank = (side: Side): Draft => ({ side, scorer: "", assist1: "", assist2: "", onIce: [], strength: "full" });

export function GoalsTracker({ gameId, userId, teamId, base }: { gameId: string; userId: string; teamId: string; base: string }) {
  const game = useGame(gameId, userId);
  const { view, stats, add, push } = game;
  const correction = useCorrection(view);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [penalty, setPenalty] = useState<{ side: Side; minutes: number; player: string; noPowerplay: boolean } | null>(null);

  const lineup = view?.lineup;
  const dressed = view?.players.filter((p) => !lineup || lineup.dressed.includes(p.id)) ?? [];
  const skaters = dressed.filter((p) => p.position !== "G");
  const grouped = [
    ...(lineup?.lines ?? []).map((ids, i) => ({ name: `Line ${i + 1}`, ids })),
    ...(lineup?.pairs ?? []).map((ids, i) => ({ name: `D pair ${i + 1}`, ids })),
  ];
  const other = skaters.filter((p) => !grouped.some((g) => g.ids.includes(p.id))).map((p) => p.id);
  if (other.length) grouped.push({ name: "Other", ids: other });

  const last = lastMine(game, ["goal", "penalty", "period_start", "period_end"]);
  const goals = stats.events.filter((e) => e.type === "goal").reverse();
  const chosen = draft ? [...new Set([...draft.onIce, draft.scorer, draft.assist1, draft.assist2].filter(Boolean))] : [];
  const duplicate = goals.some((g, i) => goals[i + 1] && g.side === goals[i + 1].side && g.occurredAt - goals[i + 1].occurredAt < 60_000);

  const toggle = (ids: string[], on: boolean) =>
    setDraft((d) => d && { ...d, onIce: on ? [...new Set([...d.onIce, ...ids])] : d.onIce.filter((x) => !ids.includes(x)) });

  async function submit() {
    if (!draft) return;
    const players: GameEvent["players"] = chosen.map((playerId) => ({ playerId, role: "on_ice" }));
    if (draft.side === "us")
      for (const [playerId, role] of [[draft.scorer, "scorer"], [draft.assist1, "assist_1"], [draft.assist2, "assist_2"]] as const)
        if (playerId) players.push({ playerId, role });
    if (draft.editing)
      await push({ op: "edit", id: draft.editing.id, baseVersion: draft.editing.version ?? 1, players, strength: draft.strength, reason: correction.reason });
    else
      await add({ type: "goal", side: draft.side, strength: draft.strength, players, needsDetails: !chosen.length, ...correction.extra }, correction.reason);
    setDraft(null);
  }

  function edit(g: GameEvent) {
    const by = (role: string) => g.players.find((p) => p.role === role)?.playerId ?? "";
    setDraft({
      side: g.side!, editing: g, scorer: by("scorer"), assist1: by("assist_1"), assist2: by("assist_2"),
      onIce: g.players.filter((p) => p.role === "on_ice").map((p) => p.playerId), strength: g.strength ?? "full",
    });
  }

  const pick = (label: string, key: "scorer" | "assist1" | "assist2", none: string) => (
    <label className="label">{label}
      <select className="input" value={draft![key]} onChange={(e) => setDraft({ ...draft!, [key]: e.target.value })}>
        <option value="">{none}</option>
        {dressed.filter((p) => ![draft!.scorer, draft!.assist1, draft!.assist2].includes(p.id) || draft![key] === p.id)
          .map((p) => <option key={p.id} value={p.id}>{view && playerLabel(view, p.id)}</option>)}
      </select>
    </label>
  );

  return (
    <TrackerShell game={game} stat="goals" base={base}>
      {correction.field}
      {duplicate && <p className="error">Possible duplicate: two goals for the same team within a minute.</p>}

      {!draft && !penalty && view && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn btn-primary h-24 text-xl" disabled={!correction.ready} onClick={() => setDraft(blank("us"))}>Goal!</button>
            <button className="btn h-24 text-xl" disabled={!correction.ready} onClick={() => setDraft(blank("them"))}>Goal against</button>
          </div>
          <button className="btn w-full" disabled={!correction.ready} onClick={() => setPenalty({ side: "them", minutes: 2, player: "", noPowerplay: false })}>Penalty</button>
          {view.game.stage === "live" && (
            <div className="card space-y-2">
              <p className="font-medium">{periodName(stats.period)} {stats.inPeriod ? "in progress" : "finished"}</p>
              {stats.inPeriod
                ? <button className="btn w-full" onClick={() => add({ type: "period_end" })}>End {periodName(stats.period).toLowerCase()}</button>
                : <button className="btn w-full" onClick={() => add({ type: "period_start" })}>Start {periodName(stats.period + 1).toLowerCase()}</button>}
              {stats.period >= 3 && (
                <form action={finishGame.bind(null, teamId, gameId)} className="space-y-2"
                  onSubmit={(e) => { if (game.waiting) { e.preventDefault(); alert("Wait until all entries are sent."); } else if (!confirm("End the game?")) e.preventDefault(); }}>
                  {stats.score.us === stats.score.them && (
                    <label className="label">Shootout winner
                      <select name="shootout" className="input"><option value="">No shootout (tie)</option><option value="us">Us</option><option value="them">{view.game.opponent}</option></select>
                    </label>
                  )}
                  <button className="btn w-full">End game</button>
                </form>
              )}
            </div>
          )}
          <button className="btn w-full" disabled={!last || !correction.ready}
            onClick={() => last && push({ op: "void", id: last.id, reason: correction.reason })}>
            Undo my last entry{last ? ` (${last.type.replace("_", " ")})` : ""}
          </button>
          {goals.length > 0 && (
            <ul className="card divide-y divide-line">
              {goals.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {g.side === "us" ? playerLabel(view, g.players.find((p) => p.role === "scorer")?.playerId ?? "") : view.game.opponent}
                    <span className="muted"> · P{(g as typeof g & { period: number }).period}</span>
                    {g.needsDetails && <span className="badge ml-2">Needs details</span>}
                  </span>
                  <span className="flex gap-2">
                    <button className="btn btn-small" onClick={() => edit(g)}>Edit</button>
                    {view.can.correct && <button className="btn btn-small" disabled={!correction.ready}
                      onClick={() => confirm("Remove this goal?") && push({ op: "void", id: g.id, reason: correction.reason })}>Remove</button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {draft && view && (
        <div className="card space-y-3">
          <h2>{draft.editing ? "Edit goal" : draft.side === "us" ? "Goal for us" : "Goal against"}</h2>
          {draft.side === "us" && (
            <>
              {pick("Who scored", "scorer", "Unknown")}
              {pick("Assist (optional)", "assist1", "None")}
              {pick("Second assist (optional)", "assist2", "None")}
            </>
          )}
          <p className="font-medium">On the ice ({chosen.filter((id) => skaters.some((p) => p.id === id)).length} skaters)</p>
          {grouped.map((g) => (
            <fieldset key={g.name} className="space-y-1">
              <button type="button" className="text-sm font-medium text-brand underline"
                onClick={() => toggle(g.ids, !g.ids.every((id) => draft.onIce.includes(id)))}>{g.name}</button>
              <div className="grid grid-cols-2 gap-2">
                {g.ids.map((id) => (
                  <button key={id} type="button" aria-pressed={chosen.includes(id)} className={`btn justify-start text-sm ${chosen.includes(id) ? "btn-primary" : ""}`}
                    onClick={() => toggle([id], !draft.onIce.includes(id))}>{playerLabel(view, id)}</button>
                ))}
              </div>
            </fieldset>
          ))}
          {chosen.length > 0 && (chosen.length < 3 || chosen.length > 6) && <p className="error">Check the players: {chosen.length} are selected.</p>}
          <Toggle options={[["full", "Full strength"], ["powerplay", "Powerplay"], ["shorthanded", "Short handed"]]}
            value={draft.strength} onChange={(strength) => setDraft({ ...draft, strength })} />
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setDraft(null)}>Cancel</button>
            <button className="btn btn-primary flex-1" disabled={!correction.ready} onClick={submit}>Submit goal</button>
          </div>
          {!draft.editing && <p className="muted">A goal is added as a shot automatically.</p>}
        </div>
      )}

      {penalty && view && (
        <div className="card space-y-3">
          <h2>Penalty</h2>
          <Toggle options={[["them", "Against them"], ["us", "Against us"]]} value={penalty.side} onChange={(side) => setPenalty({ ...penalty, side, player: "" })} />
          <label className="label">Minutes
            <select className="input" value={penalty.minutes} onChange={(e) => setPenalty({ ...penalty, minutes: Number(e.target.value) })}>
              {[2, 4, 5, 10].map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          {penalty.side === "us" && (
            <label className="label">Player (optional)
              <select className="input" value={penalty.player} onChange={(e) => setPenalty({ ...penalty, player: e.target.value })}>
                <option value="">Not recorded</option>
                {dressed.map((p) => <option key={p.id} value={p.id}>{playerLabel(view, p.id)}</option>)}
              </select>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={penalty.noPowerplay} onChange={(e) => setPenalty({ ...penalty, noPowerplay: e.target.checked })} />
            No powerplay (matching penalties)
          </label>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setPenalty(null)}>Cancel</button>
            <button className="btn btn-primary flex-1" onClick={async () => {
              await add({
                type: "penalty", side: penalty.side, details: { minutes: penalty.minutes, noPowerplay: penalty.noPowerplay },
                players: penalty.player ? [{ playerId: penalty.player, role: "penalized" }] : [], ...correction.extra,
              }, correction.reason);
              setPenalty(null);
            }}>Submit penalty</button>
          </div>
        </div>
      )}
    </TrackerShell>
  );
}
