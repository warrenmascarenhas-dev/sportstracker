"use client";

import Link from "next/link";
import { useState } from "react";
import { STATS, type StatKey } from "@/lib/permissions";
import type { RosterRow } from "./server";

type Column = [key: keyof RosterRow["values"], label: string];

export function RosterTable({ rows, columns, base, singleGame }: { rows: RosterRow[]; columns: StatKey[]; base: string; singleGame?: boolean }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "number", dir: 1 });
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState("");
  const skaterColumns: Column[] = STATS.filter((s) => columns.includes(s.key)).map((s) => [s.key, s.short]);
  const goalieColumns: Column[] = [
    ...skaterColumns.filter(([k]) => k === "number" || k === "shoots"),
    ...(columns.includes("goals") ? ([...(singleGame ? [] : [["games", "GP"]]), ["shotsAgainst", "SA"], ["goalsAgainst", "GA"], ["savePct", "SV%"]] as Column[]) : []),
    ...skaterColumns.filter(([k]) => k === "attendancePct"),
  ];
  const shown = rows.filter((r) =>
    (!position || r.position === position) &&
    (!search || r.name.toLowerCase().includes(search.toLowerCase()) || String(r.values.number ?? "") === search));
  const ordered = [...shown].sort((a, b) => {
    const value = (r: RosterRow) => (sort.key === "name" ? r.name : parseFloat(String(r.values[sort.key as keyof RosterRow["values"]])) || String(r.values[sort.key as keyof RosterRow["values"]] ?? ""));
    const x = value(a), y = value(b);
    return sort.dir * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }));
  });
  const head = (key: string, label: string) => (
    <th key={key} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
      <button className="font-semibold" onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : key === "name" || key === "number" ? 1 : -1 })}>{label}</button>
    </th>
  );
  const table = (title: string, list: RosterRow[], cols: Column[]) =>
    list.length > 0 && (
      <div className="card overflow-x-auto">
        <h2>{title}</h2>
        <table className="table">
          <thead><tr><th className="sticky left-0 bg-card"><button className="font-semibold" onClick={() => setSort({ key: "name", dir: 1 })}>Name</button></th>{cols.map(([k, l]) => head(k, l))}</tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td className="sticky left-0 bg-card"><Link className="link" href={`${base}/players/${r.id}`}>{r.name}</Link></td>
                {cols.map(([k]) => (
                  <td key={k} className="tabular-nums">{r.values[k] ?? (r.hidden && <span className="sr-only">Not shown</span>)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <>
      <div className="flex gap-2">
        <input aria-label="Search by name or number" className="input" placeholder="Search name or number" value={search} onChange={(e) => setSearch(e.target.value)} />
        {columns.includes("position") && (
          <select aria-label="Filter by position" className="input w-32" value={position} onChange={(e) => setPosition(e.target.value)}>
            <option value="">All</option>
            {["C", "LW", "RW", "D", "G"].map((p) => <option key={p}>{p}</option>)}
          </select>
        )}
      </div>
      {!rows.length && <p className="card">No players yet.</p>}
      {table("Skaters", ordered.filter((r) => !r.goalie), skaterColumns)}
      {table("Goalies", ordered.filter((r) => r.goalie), goalieColumns)}
    </>
  );
}
