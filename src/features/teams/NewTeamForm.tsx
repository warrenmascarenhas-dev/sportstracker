"use client";

import { useState, useTransition } from "react";
import { FIELDS } from "@/features/roster/csv";
import { emailColumns, emailsIn, matchColumns, playersIn, readTable, rowProblem, type Columns, type EmailColumn, type InviteRole } from "@/features/roster/sheet";
import { createTeam, createTeamFromSheet, type SheetTeam } from "./actions";
import { SheetInvites } from "./SheetInvites";

export function NewTeamForm({ timeZones, year, mail }: { timeZones: string[]; year: number; mail: boolean }) {
  const [table, setTable] = useState<string[][]>([]);
  const [columns, setColumns] = useState<Columns>({});
  const [emails, setEmails] = useState<(Omit<EmailColumn, "role"> & { role: InviteRole | "" })[]>([]);
  const [invite, setInvite] = useState(false);
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState<SheetTeam | null>(null);
  const [saving, start] = useTransition();

  async function load(file: File | undefined) {
    setProblem(""); setTable([]); setEmails([]); setInvite(false);
    if (!file) return;
    try {
      const rows = await readTable(file);
      if (rows.length < 2) return setProblem("That file needs a header row and at least one player.");
      if (rows.length > 101) return setProblem("That file has more than 100 players. Split it and import the rest from the Roster page.");
      setColumns(matchColumns(rows[0]));
      setEmails(emailColumns(rows[0]));
      setTable(rows);
    } catch {
      setProblem("That file couldn't be read. Use a .xlsx or .csv file.");
    }
  }

  const players = table.length ? playersIn(table, columns) : [];
  const rows = players.map((player, i) => ({
    player,
    problem: rowProblem(player, players),
    emails: emails.flatMap((c) => (c.role ? emailsIn(table[i + 1][c.column] ?? "").map((email) => ({ email, role: c.role as InviteRole })) : [])),
  }));
  const valid = rows.filter((r) => !r.problem);
  const links = valid.flatMap((r, player) => r.emails.map((e) => ({ ...e, player })));
  const addresses = new Set(links.map((l) => l.email)).size;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    if (!table.length) return; // No spreadsheet: the form's own action creates the team.
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setProblem("");
    start(async () => {
      const result = await createTeamFromSheet(form, valid.map((r) => r.player), invite ? links : [])
        .catch(() => ({ error: "The team couldn't be created. Check your connection and try again." }));
      if ("error" in result) setProblem(result.error);
      else setDone(result);
    });
  }

  if (done) return <SheetInvites team={done} />;
  return (
    <form action={createTeam} onSubmit={submit} className="card space-y-3">
      <label className="label">Sport
        <select name="sport" className="input" defaultValue="hockey">
          <option value="hockey">Hockey</option>
          <option disabled>Baseball (coming soon)</option>
          <option disabled>Soccer (coming soon)</option>
          <option disabled>Basketball (coming soon)</option>
        </select>
      </label>
      <label className="label">Team name<input name="name" className="input" required maxLength={80} /></label>
      <label className="label">Time zone
        <select name="time_zone" className="input" defaultValue="America/Toronto">
          {timeZones.map((z) => <option key={z}>{z}</option>)}
        </select>
      </label>
      <label className="label">Season name<input name="season" className="input" required defaultValue={`${year}–${(year + 1) % 100}`} /></label>
      <label className="label">Season starts<input type="date" name="starts_on" className="input" required defaultValue={`${year}-08-01`} /></label>
      <label className="label">Season ends<input type="date" name="ends_on" className="input" required defaultValue={`${year + 1}-05-31`} /></label>

      <div className="space-y-3 border-t border-line pt-3">
        <label className="label">Roster spreadsheet (optional)
          <input type="file" accept=".xlsx,.csv" className="input" onChange={(e) => load(e.target.files?.[0])} />
        </label>
        <p className="muted">Excel (.xlsx) or CSV, with a header row: First name, Last name, Number, Position (C, LW, RW, D or G), Shoots and any Email columns.</p>
        {table.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {FIELDS.map(([key, label]) => (
                <label key={key} className="label">{label}
                  <select className="input" value={columns[key]} onChange={(e) => setColumns({ ...columns, [key]: Number(e.target.value) })}>
                    <option value={-1}>Not in file</option>
                    {table[0].map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </label>
              ))}
              {emails.map((c) => (
                <label key={c.column} className="label">{c.header} belongs to
                  <select className="input" value={c.role} onChange={(e) => setEmails(emails.map((x) => (x === c ? { ...x, role: e.target.value as InviteRole | "" } : x)))}>
                    <option value="parent">A parent</option>
                    <option value="player">The player</option>
                    <option value="">Don't invite</option>
                  </select>
                </label>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Player</th><th>#</th><th>Pos</th><th>L/R</th><th>Check</th>{emails.length > 0 && <th>Email</th>}</tr></thead>
                <tbody>
                  {rows.map(({ player: p, problem: bad, emails: found }, i) => (
                    <tr key={i}>
                      <td>{p.first_name} {p.last_name}</td><td>{p.jersey_number}</td><td>{p.position}</td><td>{p.shoots}</td>
                      <td>{bad ? `${bad} (skipped)` : "OK"}</td>
                      {emails.length > 0 && <td>{found.map((f) => f.email).join(", ")}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {addresses > 0 && (
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
                <span>{mail ? "Email invites to" : "Create invite links for"} the {addresses === 1 ? "email address" : `${addresses} email addresses`} in this file</span>
              </label>
            )}
          </>
        )}
      </div>
      {problem && <p className="error" role="alert">{problem}</p>}
      <button className="btn btn-primary w-full" disabled={saving}>
        {saving ? "Creating…" : valid.length ? `Create team with ${valid.length} player${valid.length === 1 ? "" : "s"}` : "Create team"}
      </button>
    </form>
  );
}
