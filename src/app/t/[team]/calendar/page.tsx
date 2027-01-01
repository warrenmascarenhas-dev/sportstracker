import Link from "next/link";
import { headers } from "next/headers";
import { Flash, type Search } from "@/components/ui";
import { saveEvent } from "@/features/schedule/actions";
import { EventFields, TYPE_LABELS } from "@/features/schedule/EventFields";
import { teamContext } from "@/lib/context";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey, fmtDateTime, fmtTime } from "@/lib/time";

export default async function Calendar({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const { view: asked, month, type, past, error, message } = await searchParams;
  const ctx = await teamContext(team);
  const tz = ctx.team.time_zone;
  // Phones open in list view; larger screens in month view.
  const phone = /Mobi|Android/i.test((await headers()).get("user-agent") ?? "");
  const view = asked === "list" || asked === "month" ? asked : phone ? "list" : "month";
  const events = await q<{ id: string; type: string; title: string; starts_at: Date; location: string; status: string; needs_review: boolean }>(
    "select * from event where team_id = $1 and ($2::text is null or type = $2) order by starts_at", [team, type || null]);
  const ym = /^\d{4}-\d\d$/.test(month ?? "") ? month! : dayKey(new Date(), tz).slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const shift = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const query = (extra: Record<string, string>) => "?" + new URLSearchParams({ view, ...(type ? { type } : {}), ...extra });
  const startOfToday = dayKey(new Date(), tz);
  const listed = events.filter((e) => (past ? dayKey(e.starts_at, tz) < startOfToday : dayKey(e.starts_at, tz) >= startOfToday));
  if (past) listed.reverse();
  return (
    <>
      <h1>Calendar</h1>
      <Flash error={error} message={message} />
      <div className="flex gap-2">
        <Link href={query({ view: "month" })} className={`btn btn-small flex-1 ${view === "month" ? "btn-primary" : ""}`}>Month</Link>
        <Link href={query({ view: "list" })} className={`btn btn-small flex-1 ${view === "list" ? "btn-primary" : ""}`}>List</Link>
      </div>
      <form className="flex gap-2">
        <input type="hidden" name="view" value={view} />
        <select name="type" defaultValue={type ?? ""} aria-label="Event type" className="input">
          <option value="">All events</option>
          {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn btn-small mt-1">Filter</button>
      </form>
      {view === "month" ? (
        <div className="card">
          <div className="mb-2 flex items-center justify-between">
            <Link className="link" href={query({ month: shift(-1) })}>Previous</Link>
            <h2>{new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)))}</h2>
            <Link className="link" href={query({ month: shift(1) })}>Next</Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-xs">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="muted text-center">{d}</div>)}
            {Array.from({ length: first }, (_, i) => <div key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const key = `${ym}-${String(i + 1).padStart(2, "0")}`;
              return (
                <div key={key} className={`min-h-16 min-w-0 rounded-lg border p-1 ${key === startOfToday ? "border-brand ring-1 ring-brand" : "border-line"}`}>
                  <div className={key === startOfToday ? "font-bold text-accent" : "text-soft"}>{i + 1}</div>
                  {events.filter((e) => dayKey(e.starts_at, tz) === key).map((e) => (
                    <Link key={e.id} href={`/t/${team}/events/${e.id}`} title={e.title}
                      className={`mt-0.5 block truncate rounded px-1 py-0.5 ${e.status === "cancelled" ? "text-soft line-through" : "bg-tint font-medium text-accent"}`}>{fmtTime(e.starts_at, tz)} {e.title}</Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          <Link className="link" href={query(past ? {} : { past: "1" })}>{past ? "Show upcoming" : "Show past events"}</Link>
          {listed.map((e) => (
            <Link key={e.id} href={`/t/${team}/events/${e.id}`} className="card block">
              <span className={`font-medium ${e.status === "cancelled" ? "line-through" : ""}`}>{e.title}</span>
              {e.status === "cancelled" && <span className="badge ml-2">Cancelled</span>}
              {e.needs_review && can(ctx.roles, "events.edit") && <span className="badge ml-2">Needs review</span>}
              <span className="muted block">{fmtDateTime(e.starts_at, tz)}{e.location && ` · ${e.location}`}</span>
            </Link>
          ))}
          {!listed.length && <p className="card">No {past ? "past" : "upcoming"} events.</p>}
        </>
      )}
      {can(ctx.roles, "events.edit") && (
        <details className="card">
          <summary className="cursor-pointer font-medium">Add an event</summary>
          <form action={saveEvent.bind(null, team, null)} className="mt-3 space-y-3">
            <EventFields />
            <button className="btn btn-primary w-full">Add event</button>
          </form>
        </details>
      )}
    </>
  );
}
