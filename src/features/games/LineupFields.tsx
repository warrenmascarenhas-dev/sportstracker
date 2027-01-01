"use client";

import { useState } from "react";
import { FORWARD_SPOTS } from "./forwards";

interface Skater { id: string; label: string }

/** Forward lines and defense pairs. A player picked in one spot isn't offered in any other. */
export function LineupFields({ skaters, lines, pairs }: { skaters: Skater[]; lines: string[][]; pairs: string[][] }) {
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries([
      ...lines.flatMap((unit, n) => unit.map((id, i) => [`line${n}-${i}`, id])),
      ...pairs.flatMap((unit, n) => unit.map((id, i) => [`pair${n}-${i}`, id])),
    ]));
  const taken = new Set(Object.values(picked));
  const slot = (name: string, label: string) => (
    <select key={name} name={name} aria-label={label} className="input" value={picked[name] ?? ""}
      onChange={(e) => setPicked({ ...picked, [name]: e.target.value })}>
      <option value="">–</option>
      {skaters.filter((p) => p.id === picked[name] || !taken.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
  );
  return (
    <div className="card space-y-2">
      <h2>Forward lines</h2>
      {[0, 1, 2, 3].map((n) => (
        <div key={n}>
          <span className="muted">Line {n + 1}</span>
          <div className="grid grid-cols-3 gap-2">
            {FORWARD_SPOTS.map((spot, i) => (
              <div key={spot}>
                <p className="mt-1 text-center text-sm font-bold text-lilac" aria-hidden="true">{spot}</p>
                {slot(`line${n}-${i}`, `Line ${n + 1}, ${spot}`)}
              </div>
            ))}
          </div>
        </div>
      ))}
      <h2>Defense pairs</h2>
      {[0, 1, 2].map((n) => (
        <div key={n}><span className="muted">Pair {n + 1}</span><div className="grid grid-cols-2 gap-2">{[0, 1].map((i) => slot(`pair${n}-${i}`, `Pair ${n + 1}, defender ${i + 1}`))}</div></div>
      ))}
      <p className="muted">Incomplete lines are allowed. Anyone not placed appears under "Other".</p>
    </div>
  );
}
