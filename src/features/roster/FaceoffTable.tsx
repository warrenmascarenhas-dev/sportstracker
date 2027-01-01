import Link from "next/link";
import { pct } from "@/sports/hockey/stats";
import type { RosterRow } from "./server";

/** Faceoffs won and lost in one game, most taken first, with the team total unless only some players are shown. */
export function FaceoffTable({ rows, base, ownOnly }: { rows: RosterRow[]; base: string; ownOnly: boolean }) {
  const took = rows.flatMap((r) => (r.faceoffs ? [{ id: r.id, name: r.name, ...r.faceoffs }] : []))
    .sort((a, b) => b.won + b.lost + b.drawn - (a.won + a.lost + a.drawn));
  const total = took.reduce((t, r) => ({ won: t.won + r.won, lost: t.lost + r.lost, drawn: t.drawn + r.drawn }), { won: 0, lost: 0, drawn: 0 });
  const cells = (r: typeof total) => {
    const share = pct(r.won, r.won + r.lost);
    return (
      <>
        <td className="tabular-nums">{r.won}</td>
        <td className="tabular-nums">{r.lost}</td>
        <td className="tabular-nums">{r.drawn}</td>
        <td className="tabular-nums">{share === null ? "–" : `${share}%`}</td>
      </>
    );
  };
  return (
    <div className="card overflow-x-auto">
      <h2>Faceoffs</h2>
      {!took.length ? <p className="muted">{ownOnly ? "Your player took no faceoffs in this game." : "No faceoffs were recorded for this game."}</p> : (
        <table className="table">
          <thead><tr><th>Name</th><th>Won</th><th>Lost</th><th>Drawn</th><th>FO%</th></tr></thead>
          <tbody>
            {took.map((r) => (
              <tr key={r.id}><td><Link className="link" href={`${base}/players/${r.id}`}>{r.name}</Link></td>{cells(r)}</tr>
            ))}
            {!ownOnly && <tr className="font-semibold"><td>Team</td>{cells(total)}</tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}
