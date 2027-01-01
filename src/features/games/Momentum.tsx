"use client";

import { useEffect, useRef, useState } from "react";
import type { Milestone } from "@/sports/hockey/stats";
import { endLabel, placeLabels } from "./momentumLabels";
import { periodName } from "./types";

const describe = (m: Milestone) =>
  m.kind === "goal" ? `${m.side === "us" ? "Goal for us" : "Goal against us"}, ${m.score.us}–${m.score.them}, ${periodName(m.period)}`
    : m.kind === "game" ? `Game end, ${m.score.us}–${m.score.them}` : `${periodName(m.period)} end, ${m.score.us}–${m.score.them}`;

const GOAL_WIDTH = 52, GOAL_ROW = 24, END_ROW = 18;
/** Room for bold capitals at the small text size. */
const textWidth = (text: string) => text.length * 8;

export function Momentum({ points, milestones }: { points: { t: number; v: number }[]; milestones: Milestone[] }) {
  // Labels are placed by the chart's real width, so they only stack when they'd overlap.
  const chart = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(chart.current!);
    return () => watch.disconnect();
  }, []);

  const maxT = Math.max(points.at(-1)?.t ?? 0, 60_000);
  const maxV = Math.max(2, ...points.map((p) => Math.abs(p.v)));
  const x = (t: number) => (t / maxT) * 300;
  const pixel = (t: number) => (t / maxT) * width;
  const line = points.map((p) => `${x(p.t).toFixed(1)},${(40 - (p.v / maxV) * 36).toFixed(1)}`).join(" ");
  const now = points.at(-1)?.v ?? 0;
  const state = Math.abs(now) < 0.3 ? "Even" : now > 0 ? "With us" : "With them";

  const goals = milestones.filter((m) => m.kind === "goal");
  const ends = milestones.filter((m) => m.kind !== "goal");
  // The chart has 10px of space either side that labels may use.
  const endSpots = placeLabels(ends.map((m) => ({ x: pixel(m.t), width: textWidth(endLabel(m)) })), -10, width + 10);
  const rowsIn = (spots: { row: number }[]) => Math.max(0, ...spots.map((s) => s.row + 1));

  /** Each goal is numbered for its team. Ours stack upwards from the top, theirs downwards from the bottom. */
  const lane = (side: "us" | "them") => {
    const mine = goals.filter((g) => g.side === side);
    if (!mine.length) return null;
    const spots = placeLabels(mine.map((g) => ({ x: pixel(g.t), width: GOAL_WIDTH })), -10, width + 10);
    const edge = side === "us" ? "bottom" : "top";
    return (
      <div className="relative mx-2.5" style={{ height: rowsIn(spots) * GOAL_ROW }} aria-hidden="true">
        {mine.map((g, i) => spots[i].row > 0 && (
          <span key={g.id} className={`absolute w-px ${side === "us" ? "bg-brand" : "bg-blue"}`} style={{ left: pixel(g.t), [edge]: 0, height: spots[i].row * GOAL_ROW }} />
        ))}
        {mine.map((g, i) => (
          <span key={g.id} title={describe(g)} style={{ left: spots[i].left, width: GOAL_WIDTH, [edge]: spots[i].row * GOAL_ROW + 2 }}
            className={`absolute flex h-5 items-center justify-center rounded-full text-xs font-bold whitespace-nowrap text-white tabular-nums ring-2 ring-card ${side === "us" ? "bg-brand" : "bg-blue"}`}>Goal {g.score[side]}</span>
        ))}
      </div>
    );
  };

  return (
    <div className="card">
      <p className="mb-2 flex justify-between font-medium">
        <span>Momentum</span>
        <span className="muted">{state}</span>
      </p>
      {lane("us")}
      <div ref={chart} className="mx-2.5">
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
        <div className="relative mx-2.5 mt-1" style={{ height: rowsIn(endSpots) * END_ROW }} aria-hidden="true">
          {ends.map((m, i) => (
            <span key={m.id} title={describe(m)} style={{ left: endSpots[i].left, top: endSpots[i].row * END_ROW, width: textWidth(endLabel(m)) }}
              className={`absolute text-center text-xs font-bold whitespace-nowrap ${m.kind === "game" ? "" : "text-soft"}`}>{endLabel(m)}</span>
          ))}
        </div>
      )}
      <ol className="sr-only">{milestones.map((m) => <li key={m.id}>{describe(m)}</li>)}</ol>
      <p className="muted mt-2">
        Above the line, in purple: more of the recent shots are ours. Below, in blue: theirs.
        {goals.length > 0 && " Goals are numbered for each team."}
      </p>
    </div>
  );
}
