import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, type Search } from "@/components/ui";
import { answer, correctAttendance, saveEvent, setEventStatus } from "@/features/schedule/actions";
import { EventFields, TYPE_LABELS } from "@/features/schedule/EventFields";
import { teamContext } from "@/lib/context";
import { isUuid, one, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey, fmtDateTime, fmtTime, timeKey } from "@/lib/time";

export default async function EventPage({ params, searchParams }: { params: Promise<{ team: string; event: string }>; searchParams: Search }) {
  const { team, event: eventId } = await params;
  const { error, message } = await searchParams;
  const ctx = await teamContext(team);
  const tz = ctx.team.time_zone;
  const e = isUuid(eventId)
    ? await one<any>(
        `select e.*, g.id as game_id, g.home_away, o.name as opponent from event e left join game g on g.event_id = e.id
         left join opponent o on o.id = g.opponent_id where e.id = $1 and e.team_id = $2`, [eventId, team])
    : undefined;
  if (!e) notFound();
  const rows = await q<{ id: string; name: string; answer: string | null; note: string; actual: string | null }>(
    `select p.id, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name as name, a.answer, coalesce(a.note,'') as note, a.actual
     from roster_entry r join player p on p.id = r.player_id left join attendance a on a.player_id = p.id and a.event_id = $1
     where r.season_id = $2 and r.active order by r.jersey_number`, [eventId, e.season_id]);
  const started = e.starts_at.getTime() < Date.now();
  const manager = can(ctx.roles, "attendance.answerAny");
  const count = (v: string | null) => rows.filter((r) => r.answer === v).length;
  return (
    <>
      <Flash error={error} message={message} />
      <div className="card space-y-1">
        <h1>{e.title} {e.status === "cancelled" && <span className="badge">Cancelled</span>}</h1>
        <p>{TYPE_LABELS[e.type]} · {fmtDateTime(e.starts_at, tz)} to {fmtTime(e.ends_at, tz)}</p>
        {e.location && <p>{e.location}</p>}
        {e.notes && <p className="muted whitespace-pre-wrap">{e.notes}</p>}
        {e.game_id && <Link className="link" href={`/t/${team}/games/${e.game_id}`}>Game page</Link>}
      </div>
      <div className="card">
        <h2>Attendance</h2>
        <p className="muted">Yes {count("yes")} · No {count("no")} · Maybe {count("maybe")} · No answer {count(null)}</p>
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const own = ctx.playerIds.includes(r.id) && can(ctx.roles, "attendance.answerOwn");
            const mayAnswer = manager || (own && !started);
            return (
              <li key={r.id} className="space-y-1 py-2">
                <div className="flex justify-between gap-2">
                  <span>{r.name}</span>
                  <span className="capitalize">{r.answer ?? "No answer"}{r.actual && ` · ${r.actual}`}</span>
                </div>
                {r.note && (own || can(ctx.roles, "attendance.readNotes")) && <p className="muted">{r.note}</p>}
                {mayAnswer && (
                  <form action={answer.bind(null, team, eventId, r.id)} className="flex flex-wrap gap-2">
                    {own && <input name="note" defaultValue={r.note} placeholder="Note (no medical details)" aria-label={`Note for ${r.name}`} className="input" />}
                    {["yes", "no", "maybe"].map((v) => (
                      <button key={v} name="answer" value={v} className={`btn btn-small capitalize ${r.answer === v ? "btn-primary" : ""}`}>{v}</button>
                    ))}
                  </form>
                )}
                {started && can(ctx.roles, "attendance.correct") && (
                  <div className="flex gap-2">
                    {(["attended", "absent"] as const).map((v) => (
                      <form key={v} action={correctAttendance.bind(null, team, eventId, r.id, v)}>
                        <button className={`btn btn-small capitalize ${r.actual === v ? "btn-primary" : ""}`}>{v}</button>
                      </form>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {can(ctx.roles, "events.edit") && (
        <>
          <details className="card">
            <summary className="cursor-pointer font-medium">Edit event</summary>
            <form action={saveEvent.bind(null, team, eventId)} className="mt-3 space-y-3">
              <EventFields event={{ ...e, date: dayKey(e.starts_at, tz), start: timeKey(e.starts_at, tz), end: timeKey(e.ends_at, tz) }} />
              <button className="btn btn-primary w-full">Save</button>
            </form>
          </details>
          <form action={setEventStatus.bind(null, team, eventId, e.status === "cancelled" ? "scheduled" : "cancelled")}>
            <button className="btn w-full">{e.status === "cancelled" ? "Restore event" : "Cancel event"}</button>
          </form>
        </>
      )}
    </>
  );
}
