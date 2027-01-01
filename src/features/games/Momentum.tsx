import type { Milestone } from "@/sports/hockey/stats";
import { periodName } from "./types";

const describe = (m: Milestone) =>
  m.kind === "goal" ? `${m.side === "us" ? "Goal for us" : "Goal against us"}, ${m.score.us}–${m.score.them}, ${periodName(m.period)}`
    : m.kind === "game" ? `Game end, ${m.score.us}–${m.score.them}` : `${periodName(m.period)} end, ${m.score.us}–${m.score.them}`;
const shortEnd = (m: Milestone) => (m.kind === "game" ? "Game end" : m.period <= 3 ? `P${m.period} end` : m.period === 4 ? "OT end" : `OT${m.period - 3} end`);

export function Momentum({ points, milestones }: { points: { t: number; v: number }[]; milestones: Milestone[] }) {
  const maxT = Math.max(points.at(-1)?.t ?? 0, 60_000);
  const maxV = Math.max(2, ...points.map((p) => Math.abs(p.v)));
  const x = (t: number) => (t / maxT) * 300;
  const left = (t: number) => `${((t / maxT) * 100).toFixed(2)}%`;
  const line = points.map((p) => `${x(p.t).toFixed(1)},${(40 - (p.v / maxV) * 36).toFixed(1)}`).join(" ");
  const now = points.at(-1)?.v ?? 0;
  const state = Math.abs(now) < 0.3 ? "Even" : now > 0 ? "With us" : "With them";

  const goals = milestones.filter((m) => m.kind === "goal");
  // Labels that would touch the one before drop to the next row.
  const rows: number[] = [];
  const ends = milestones.filter((m) => m.kind !== "goal").map((m) => {
    const at = (m.t / maxT) * 100;
    const free = rows.findIndex((last) => at - last >= 20);
    const row = free < 0 ? rows.length : free;
    rows[row] = at;
    return { ...m, row, shift: at < 10 ? "0" : at > 90 ? "-100%" : "-50%" };
  });

  /** Each goal is numbered for its team, so ours reads 1, 2, 3 along the top. */
  const lane = (side: "us" | "them") => goals.some((g) => g.side === side) && (
    <div className="relative mx-2.5 h-6" aria-hidden="true">
      {goals.filter((g) => g.side === side).map((g) => (
        <span key={g.id} title={describe(g)} style={{ left: left(g.t) }}
          className={`absolute grid size-5 -translate-x-1/2 place-items-center rounded-full text-xs font-bold text-white tabular-nums ring-2 ring-card ${side === "us" ? "bg-brand" : "bottom-0 bg-blue"}`}>{g.score[side]}</span>
      ))}
    </div>
  );

  return (
    <div className="card">
      <p className="mb-2 flex justify-between font-medium">
        <span>Momentum</span>
        <span className="muted">{state}</span>
      </p>
      {lane("us")}
      <div className="mx-2.5">
        <svg viewBox="0 0 300 80" className="block w-full overflow-visible" role="img" aria-label={`Momentum chart. ${state}.`}>
          <line x1="0" x2="300" y1="40" y2="40" stroke="currentColor" opacity="0.3" strokeDasharray="4 4" />
          {ends.map((m) => (
            <line key={m.id} x1={x(m.t)} x2={x(m.t)} y1="0" y2="80" stroke="var(--soft)" strokeWidth={m.kind === "game" ? 2 : 1}
              strokeDasharray={m.kind === "game" ? undefined : "3 3"} vectorEffect="non-scaling-stroke" />
          ))}
          {goals.map((g) => (
            <line key={g.id} x1={x(g.t)} x2={x(g.t)} y1={g.side === "us" ? 0 : 80} y2="40" stroke={`var(--${g.side})`} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          ))}
          {/* Purple above the line for us, blue below it for them. */}
          {([["us", 0], ["them", 40]] as const).map(([side, y]) => (
            <svg key={side} y={y} width="300" height="40" viewBox={`0 ${y} 300 40`}>
              <polygon points={`0,40 ${line} ${x(points.at(-1)?.t ?? 0).toFixed(1)},40`} fill={`var(--${side})`} opacity="0.3" />
              <polyline points={line} fill="none" stroke={`var(--${side})`} strokeWidth="2.5" strokeLinejoin="round" />
            </svg>
          ))}
        </svg>
      </div>
      {lane("them")}
      {ends.length > 0 && (
        <div className="relative mx-2.5 mt-1" style={{ height: `${rows.length * 1.125}rem` }} aria-hidden="true">
          {ends.map((m) => (
            <span key={m.id} title={describe(m)} style={{ left: left(m.t), top: `${m.row * 1.125}rem`, transform: `translateX(${m.shift})` }}
              className={`absolute text-xs whitespace-nowrap ${m.kind === "game" ? "font-bold" : "text-soft"}`}>{shortEnd(m)}</span>
          ))}
        </div>
      )}
      <ol className="sr-only">{milestones.map((m) => <li key={m.id}>{describe(m)}</li>)}</ol>
      <p className="muted mt-2">
        Above the line, in purple: more of the recent shots are ours. Below, in blue: theirs.
        {goals.length > 0 && " Circles are goals, numbered for each team."}
      </p>
    </div>
  );
}
