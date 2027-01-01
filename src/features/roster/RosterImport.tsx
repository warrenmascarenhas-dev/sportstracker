"use client";

import { useState } from "react";
import { importPlayers } from "./actions";
import { FIELDS } from "./csv";
import { matchColumns, playersIn, readTable, rowProblem } from "./sheet";

export function RosterImport({ teamId, existing }: { teamId: string; existing: string[] }) {
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Record<string, number>>({});
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    setResult("");
    try {
      const table = await readTable(file);
      if (table.length < 2) return setResult("That file needs a header row and at least one player.");
      setRows(table);
      setMap(matchColumns(table[0]));
    } catch {
      setResult("That file couldn't be read. Use a .csv or .xlsx file.");
    }
  }

  const players = playersIn(rows, map);
  const problem = (p: (typeof players)[number]) => rowProblem(p, players);
  const valid = players.filter((p) => !problem(p));

  async function save() {
    setBusy(true);
    const r = await importPlayers(teamId, valid);
    setBusy(false);
    setRows([]);
    setResult(`Saved ${r.saved} player(s). ${r.errors.join(" ")}`);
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
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Player</th><th>#</th><th>Pos</th><th>L/R</th><th>Check</th></tr></thead>
                <tbody>
                  {players.map((p, i) => (
                    <tr key={i}>
                      <td>{p.first_name} {p.last_name}</td><td>{p.jersey_number}</td><td>{p.position}</td><td>{p.shoots}</td>
                      <td>{problem(p) || (existing.includes(`${p.first_name} ${p.last_name}`.toLowerCase()) ? "Updates existing" : "New")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">Nothing is saved until you confirm. Rows with problems are skipped.</p>
            <button className="btn btn-primary w-full" disabled={busy || !valid.length} onClick={save}>Save {valid.length} player(s)</button>
          </>
        )}
      </div>
    </details>
  );
}
