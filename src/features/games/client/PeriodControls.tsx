"use client";

import { finishGame } from "../actions";
import { periodName } from "../types";
import type { GameHook } from "./useGame";

/** Period 1 end, then Period 2 end, then Game ended or OT, then Game ended. */
export function PeriodControls({ game, teamId, gameId }: { game: GameHook; teamId: string; gameId: string }) {
  const { view, stats, add, waiting } = game;
  if (!view || view.game.stage !== "live" || !view.can.goals) return null;
  const period = stats.period;
  const endPeriod = (question: string) => { if (confirm(question)) add({ type: "period_end", details: { period } }); };
  return (
    <div className="card space-y-2">
      <p className="font-medium">{periodName(period)} in progress</p>
      {period < 3 ? (
        <button className="btn btn-primary w-full" onClick={() => endPeriod(`End period ${period}?`)}>Period {period} end</button>
      ) : (
        <form action={finishGame.bind(null, teamId, gameId)} className="space-y-2"
          onSubmit={(e) => {
            if (waiting) { e.preventDefault(); alert("Wait until all entries are sent."); }
            else if (!confirm("End the game? Goals, shots and faceoffs will be locked.")) e.preventDefault();
          }}>
          <input type="hidden" name="period" value={period} />
          {stats.score.us === stats.score.them && (
            <label className="label">Shootout winner
              <select name="shootout" className="input"><option value="">No shootout (tie)</option><option value="us">Us</option><option value="them">{view.game.opponent}</option></select>
            </label>
          )}
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1">Game ended</button>
            {period === 3 && <button type="button" className="btn flex-1" onClick={() => endPeriod("Go to overtime?")}>OT</button>}
          </div>
        </form>
      )}
    </div>
  );
}
