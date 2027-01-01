import Link from "next/link";
import { pct, ZONES } from "@/sports/hockey/stats";
import type { LiveRow } from "../liveRoster";

const sum = (rows: LiveRow[], pick: (r: LiveRow) => number | undefined) => rows.reduce((n, r) => n + (pick(r) ?? 0), 0);

/** Team shots and every player's stats for this game. The rows arrive with each live update. */
export function LiveRoster({ rows, live, shots, teamBase }: { rows: LiveRow[]; live: boolean; shots: { us: number; them: number }; teamBase: string }) {
  const skaters = rows.filter((r) => !r.goalie), goalies = rows.filter((r) => r.goalie && r.shotsAgainst !== undefined);
  if (!skaters.length) return null;
  // Some rows may be hidden from this viewer, so look at all of them to choose the columns.
  const partial = rows.some((r) => r.hidden);
  const columns = ([["G", "Goals", "goals"], ["A", "Assists", "assists"], ["PTS", "Points", "points"], ["+/−", "Plus/minus", "plusMinus"]] as const)
    .filter(([, , key]) => skaters.some((r) => r[key] !== undefined));
  const faceoffs = skaters.some((r) => r.faceoffs);
  const notShown = (key: string, span = 1, className = "") => <td key={key} colSpan={span} className={className}><span className="sr-only">Not shown</span></td>;
  const name = (r: LiveRow) => (
    <td className="sticky -left-1 bg-card shadow-[-4px_0_0_var(--card)]">
      {r.number != null && <span className="mr-1.5 inline-block w-7 text-soft tabular-nums">{r.number}</span>}
      <Link className="link" prefetch={false} href={`${teamBase}/players/${r.id}`}>{r.name}</Link>
    </td>
  );
  // Zeros are dimmed so the players with something to show stand out.
  const cell = (key: string, n: number, className = "") => <td key={key} className={`tabular-nums ${n ? "font-semibold" : "text-soft"} ${className}`}>{n}</td>;
  const zone = (key: string, [won, lost]: readonly [number, number]) => <td key={key} className={`tabular-nums ${won + lost ? "font-semibold" : "text-soft"}`}>{won + lost ? `${won}–${lost}` : "–"}</td>;
  const taken = (r: LiveRow) => (r.faceoffs ? r.faceoffs.won + r.faceoffs.lost + r.faceoffs.drawn : 0);
  const edge = "border-l border-line pl-4";
  return (
    <section className="card space-y-3" aria-label={live ? "Live roster" : "Roster"}>
      <h2 className="flex items-center gap-2">{live ? "Live roster" : "Roster"}{live && <span className="badge">Updates as stats are entered</span>}</h2>
      <dl className="grid grid-cols-2 gap-3">
        {([["Shots for", shots.us, ""], ["Shots against", shots.them, "tally-them"]] as const).map(([label, n, side]) => (
          <div key={label} className={`tally ${side}`}><dt className="text-sm text-soft">{label}</dt><dd className="text-2xl font-bold tabular-nums">{n}</dd></div>
        ))}
      </dl>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            {faceoffs && (
              <tr>
                <th className="sticky -left-1 bg-card shadow-[-4px_0_0_var(--card)]" /><th colSpan={columns.length} hidden={!columns.length} />
                <th colSpan={3} className={edge}>Faceoffs</th><th colSpan={3}>Won–lost by zone</th>
              </tr>
            )}
            <tr>
              <th className="sticky -left-1 bg-card shadow-[-4px_0_0_var(--card)]">Player</th>
              {columns.map(([short, full]) => <th key={short}><abbr title={full} className="no-underline">{short}</abbr></th>)}
              {faceoffs && <><th className={edge}>Taken</th><th>Won</th><th>Lost</th>{ZONES.map(([key, label]) => <th key={key}><abbr title={`${label} zone, won–lost`} className="no-underline">{label.slice(0, 3)}</abbr></th>)}</>}
            </tr>
          </thead>
          <tbody>
            {skaters.map((r) => (
              <tr key={r.id}>
                {name(r)}
                {columns.map(([, , key]) => (r.hidden ? notShown(key) : cell(key, r[key] ?? 0)))}
                {faceoffs && r.hidden && notShown("faceoffs", 3 + ZONES.length, edge)}
                {r.faceoffs && <>{cell("taken", taken(r), edge)}{cell("won", r.faceoffs.won)}{cell("lost", r.faceoffs.lost)}{ZONES.map(([key]) => zone(key, r.faceoffs!.zones[key]))}</>}
              </tr>
            ))}
            {!partial && <tr className="font-semibold">
              <td className="sticky -left-1 bg-card shadow-[-4px_0_0_var(--card)]">Team</td>
              {columns.map(([, , key]) => <td key={key} className="tabular-nums">{key === "plusMinus" ? "" : sum(skaters, (r) => r[key])}</td>)}
              {faceoffs && (
                <>
                  <td className={`tabular-nums ${edge}`}>{sum(skaters, taken)}</td>
                  <td className="tabular-nums">{sum(skaters, (r) => r.faceoffs?.won)}</td>
                  <td className="tabular-nums">{sum(skaters, (r) => r.faceoffs?.lost)}</td>
                  {ZONES.map(([key]) => zone(key, [sum(skaters, (r) => r.faceoffs?.zones[key][0]), sum(skaters, (r) => r.faceoffs?.zones[key][1])]))}
                </>
              )}
            </tr>}
          </tbody>
        </table>
      </div>
      {partial && <p className="muted">Your team shows stats for your own player only.</p>}
      {faceoffs && <p className="muted">Taken includes draws. Off, Neu and Def are the offensive, neutral and defensive zones, counting only faceoffs entered with a location.</p>}
      {goalies.length > 0 && (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th className="sticky -left-1 bg-card shadow-[-4px_0_0_var(--card)]">Goalie</th><th>Shots against</th><th>Goals against</th><th>Save %</th></tr></thead>
            <tbody>
              {goalies.map((r) => {
                const save = pct(r.shotsAgainst! - r.goalsAgainst!, r.shotsAgainst!);
                return <tr key={r.id}>{name(r)}{cell("sa", r.shotsAgainst!)}{cell("ga", r.goalsAgainst!)}<td className="tabular-nums">{save === null ? "–" : `${save}%`}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
