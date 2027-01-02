"use client";

import { useState } from "react";
import { importStats, removeImportedStats } from "./actions";
import { readTable } from "./sheet";
import { leftOut, matchStatColumns, readStats, ROW_FIELDS, STAT_FIELDS, statProblem, type ImportedStats, type StatColumns, type StatPlayer } from "./statSheet";

const SHOWN: [key: keyof ImportedStats, label: string][] = [
  ["games", "GP"], ["goals", "G"], ["assists", "A"], ["plus", "+"], ["minus", "−"], ["extraPlusMinus", "+/−"],
  ["fow", "FO won"], ["fol", "FO lost"], ["shotsAgainst", "SA"], ["goalsAgainst", "GA"],
];

export function StatsImport({ teamId, season, players, trackedGames, imported }: {
  teamId: string; season: string; players: StatPlayer[]; trackedGames: number; imported: number;
}) {
  const [table, setTable] = useState<string[][]>([]);
  const [columns, setColumns] = useState<StatColumns>({});
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    setResult("");
    setTable([]);
    setPicked({});
    try {
      const read = await readTable(file);
      if (read.length < 2) return setResult("That file needs a header row and at least one player.");
      setTable(read);
      setColumns(matchStatColumns(read[0]));
    } catch {
      setResult("That file couldn't be read. Use a .csv or .xlsx file.");
    }
  }

  const rows = readStats(table, columns, players).map((r, i) => ({ ...r, playerId: picked[i] ?? r.playerId }));
  const problem = (r: (typeof rows)[number]) =>
    !r.playerId ? "" : rows.filter((x) => x.playerId === r.playerId).length > 1 ? "Player chosen twice" : statProblem(r.stats);
  const usesExtra = !(columns.plus >= 0 && columns.minus >= 0) && columns.plusMinus >= 0;
  const shown = SHOWN.filter(([key]) => rows[0] && key in rows[0].stats &&
    (key === "extraPlusMinus" ? usesExtra : key === "plus" || key === "minus" ? !usesExtra : true));
  const ready = shown.length ? rows.filter((r) => r.playerId && !problem(r)) : [];

  async function run(action: () => Promise<{ message: string; done: boolean }>) {
    setBusy(true);
    try {
      const r = await action();
      if (r.done) setTable([]);
      setResult(r.message);
    } catch {
      setResult("That didn't work. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <details className="card">
      <summary className="cursor-pointer font-medium">Import season stats</summary>
      <div className="mt-3 space-y-3">
        <p className="muted">
          For stats from before you tracked games here. They&apos;re added to the {season} totals of players already on the roster.
        </p>
        {trackedGames > 0 && (
          <p className="notice">
            {trackedGames === 1 ? "1 game is" : `${trackedGames} games are`} already counted from live tracking this season. Leave {trackedGames === 1 ? "it" : "them"} out
            of the file, or those stats count twice.
          </p>
        )}
        <input type="file" accept=".csv,.xlsx" aria-label="Stats file" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        {result && <p className="notice" role="status">{result}</p>}
        {table.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {[...ROW_FIELDS, ...STAT_FIELDS].map(([key, label]) => (
                <label key={key} className="label">{label}
                  <select className="input" value={columns[key]} onChange={(e) => { setColumns({ ...columns, [key]: Number(e.target.value) }); setPicked({}); }}>
                    <option value={-1}>Not in file</option>
                    {table[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <p className="muted">
              Points and percentages are worked out from these numbers. {leftOut(columns).join(" ")}
              {usesExtra && " A single Plus/Minus number changes that total only, not the separate Plus and Minus."}
            </p>
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>In the file</th><th>Player</th>{shown.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.label}{r.playerId && problem(r) && <strong className="block text-sm">{problem(r)}</strong>}</td>
                      <td>
                        <select className="input min-w-40" aria-label={`Player for ${r.label}`} value={r.playerId} onChange={(e) => setPicked({ ...picked, [i]: e.target.value })}>
                          <option value="">Skip this row</option>
                          {players.map((p) => <option key={p.id} value={p.id}>{p.number !== null && `#${p.number} `}{p.name}</option>)}
                        </select>
                      </td>
                      {shown.map(([key]) => <td key={key} className="tabular-nums">{Number.isNaN(r.stats[key]) ? "?" : r.stats[key]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              Nothing is saved until you confirm. Rows with problems are skipped. If a player already has imported stats, the ones in this file replace them.
            </p>
            <button className="btn btn-primary w-full" disabled={busy || !ready.length}
              onClick={() => run(() => importStats(teamId, ready.map((r) => ({ player_id: r.playerId, stats: r.stats }))))}>
              Save stats for {ready.length} player{ready.length === 1 ? "" : "s"}
            </button>
          </>
        )}
        {imported > 0 && (
          <details>
            <summary className="link cursor-pointer">Remove imported stats</summary>
            <div className="mt-2 space-y-2">
              <p className="muted">
                {imported} player{imported === 1 ? " has" : "s have"} imported stats in {season}. Removing them can&apos;t be undone, but you can import the file again.
                Tracked games aren&apos;t changed.
              </p>
              <button className="btn" disabled={busy} onClick={() => run(() => removeImportedStats(teamId))}>Remove all imported stats</button>
            </div>
          </details>
        )}
      </div>
    </details>
  );
}
