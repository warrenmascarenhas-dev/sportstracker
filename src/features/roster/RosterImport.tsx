"use client";

import { useState } from "react";
import { importPlayers } from "./actions";
import { FIELDS } from "./csv";
import { matchColumns, playersIn, readTable, rowProblem } from "./sheet";
import { leftOut, matchStatColumns, readStats, shownStats, STAT_FIELDS, statProblem, usesOneNumber, type StatColumns } from "./statSheet";
import { TrackedGamesNote } from "./TrackedGamesNote";

export function RosterImport({ teamId, existing, trackedGames }: { teamId: string; existing: string[]; trackedGames: number }) {
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Record<string, number>>({});
  const [statMap, setStatMap] = useState<StatColumns>({});
  const [withStats, setWithStats] = useState(false);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    setResult("");
    try {
      const table = await readTable(file);
      if (table.length < 2) return setResult("That file needs a header row and at least one player.");
      setRows(table);
      setMap(matchColumns(table[0]));
      // Only the stats: who each row is about comes from the roster columns.
      const all = matchStatColumns(table[0]);
      const stats = Object.fromEntries(STAT_FIELDS.map(([key]) => [key, all[key]]));
      setStatMap(stats);
      setWithStats(shownStats(stats).length > 0);
    } catch {
      setResult("That file couldn't be read. Use a .csv or .xlsx file.");
    }
  }

  const players = playersIn(rows, map);
  const problem = (p: (typeof players)[number]) => rowProblem(p, players);
  const stats = readStats(rows, statMap, []).map((r) => r.stats);
  const shown = withStats ? shownStats(statMap) : [];
  const ready = players.flatMap((p, i) => problem(p) ? [] : [{ ...p, stats: shown.length && !statProblem(stats[i]) ? stats[i] : undefined }]);

  async function save() {
    setBusy(true);
    try {
      const r = await importPlayers(teamId, ready);
      setRows([]);
      setResult(`Saved ${r.saved} player(s)${r.stats ? `, with stats for ${r.stats}` : ""}. ${r.errors.join(" ")}`);
    } catch {
      setResult("That didn't work. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <details className="card">
      <summary className="cursor-pointer font-medium">Import from a CSV or Excel file</summary>
      <div className="mt-3 space-y-3">
        <input type="file" accept=".csv,.xlsx" aria-label="Roster file" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        {result && <p className="notice">{result}</p>}
        {rows.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {FIELDS.map(([key, label]) => (
                <label key={key} className="label">{label}
                  <select className="input" value={map[key]} onChange={(e) => setMap({ ...map, [key]: Number(e.target.value) })}>
                    <option value={-1}>Not in file</option>
                    {rows[0].map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={withStats} onChange={(e) => setWithStats(e.target.checked)} />
              Also import season stats from this file
            </label>
            {withStats && (
              <>
                <TrackedGamesNote games={trackedGames} />
                <div className="grid grid-cols-2 gap-2">
                  {STAT_FIELDS.map(([key, label]) => (
                    <label key={key} className="label">{label}
                      <select className="input" value={statMap[key]} onChange={(e) => setStatMap({ ...statMap, [key]: Number(e.target.value) })}>
                        <option value={-1}>Not in file</option>
                        {rows[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                <p className="muted">
                  Points and percentages are worked out from these numbers. {leftOut(statMap, rows[0]).join(" ")}
                  {usesOneNumber(statMap) && " A single Plus/Minus number changes that total only, not the separate Plus and Minus."}
                  {" "}If a player already has imported stats, the ones in this file replace them.
                </p>
              </>
            )}
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Player</th><th>#</th><th>Pos</th><th>L/R</th>{shown.map(([key, label]) => <th key={key}>{label}</th>)}<th>Check</th></tr></thead>
                <tbody>
                  {players.map((p, i) => (
                    <tr key={i}>
                      <td>{p.first_name} {p.last_name}</td><td>{p.jersey_number}</td><td>{p.position}</td><td>{p.shoots}</td>
                      {shown.map(([key]) => <td key={key} className="tabular-nums">{Number.isNaN(stats[i][key]) ? "?" : stats[i][key]}</td>)}
                      <td>
                        {problem(p) || (existing.includes(`${p.first_name} ${p.last_name}`.toLowerCase()) ? "Updates existing" : "New")}
                        {!problem(p) && shown.length > 0 && statProblem(stats[i]) && <strong className="block text-sm">Stats skipped: {statProblem(stats[i])}</strong>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">Nothing is saved until you confirm. Rows with problems are skipped.</p>
            <button className="btn btn-primary w-full" disabled={busy || !ready.length} onClick={save}>Save {ready.length} player(s)</button>
          </>
        )}
      </div>
    </details>
  );
}
