import Link from "next/link";
import { fmtDate } from "@/lib/time";
import type { gamePrep } from "./prep";

export function Prep({ prep, base, tz }: { prep: NonNullable<Awaited<ReturnType<typeof gamePrep>>>; base: string; tz: string }) {
  return (
    <section className="card space-y-3">
      <h2>Game prep: {prep.opponent}</h2>
      {!prep.played && <p className="muted">We haven't played them this season.</p>}
      {prep.last && (
        <div>
          <p>Season record against them: <b>{prep.record}</b></p>
          <p>Last game: <Link className="link" href={`${base}/games/${prep.last.id}/roster`}>{fmtDate(prep.last.at, tz)}, {prep.last.result} {prep.last.score.us}–{prep.last.score.them}</Link></p>
          {prep.last.scorers.length > 0 && <p className="muted">Scorers: {prep.last.scorers.join(", ")}</p>}
        </div>
      )}
      {prep.highlights.length > 0 && (
        <div>
          <h3 className="font-medium">Player highlights</h3>
          {prep.highlights.map((h) => <p key={h.id} className="text-sm"><b>{h.name}:</b> {h.lines.join(". ")}</p>)}
        </div>
      )}
      {prep.notes.length > 0 && (
        <div>
          <h3 className="font-medium">Past game notes</h3>
          {prep.notes.map((n, i) => <p key={i} className="text-sm whitespace-pre-wrap">{fmtDate(n.starts_at, tz)}, {n.author}: {n.body}</p>)}
        </div>
      )}
    </section>
  );
}
