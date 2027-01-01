import Link from "next/link";
import { Flash, ResultBadge, type Search } from "@/components/ui";
import { playedGames, record } from "@/features/stats";
import { answer } from "@/features/schedule/actions";
import { gamePrep } from "@/features/games/prep";
import { Prep } from "@/features/games/PrepCard";
import { teamContext } from "@/lib/context";
import { one, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey, fmtDate, fmtDateTime } from "@/lib/time";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const { error } = await searchParams;
  const ctx = await teamContext(team);
  const tz = ctx.team.time_zone;
  const base = `/t/${team}`;
  const game = await one<{ id: string; stage: string; opponent: string; home_away: string; starts_at: Date; location: string }>(
    `select g.id, g.stage, o.name as opponent, g.home_away, e.starts_at, e.location from game g
     join event e on e.id = g.event_id join opponent o on o.id = g.opponent_id
     where g.team_id = $1 and e.status = 'scheduled' and g.stage in ('scheduled','live','ended')
       and (g.stage <> 'scheduled' or e.starts_at > now() - interval '12 hours')
     order by (g.stage = 'live') desc, e.starts_at limit 1`, [team]);
  const nextEvent = await one<{ id: string; title: string; starts_at: Date }>(
    "select id, title, starts_at from event where team_id = $1 and status = 'scheduled' and starts_at > now() order by starts_at limit 1", [team]);
  const mine = nextEvent && ctx.playerIds.length
    ? await q<{ id: string; name: string; answer: string | null }>(
        `select p.id, p.first_name as name, a.answer from player p left join attendance a on a.player_id = p.id and a.event_id = $2
         where p.id = any($1::uuid[])`, [ctx.playerIds, nextEvent.id])
    : [];
  const played = await playedGames(ctx.season.id);
  const prep = await gamePrep(ctx);
  const today = dayKey(new Date(), tz);
  const totals = record(played);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {error && <div className="md:col-span-2"><Flash error={error} /></div>}
      <section className="scoreboard rink space-y-4 py-7 text-center md:col-span-2">
        <h2 className="text-sm text-on-deep">{game?.stage === "live" ? "Live game" : game?.stage === "ended" ? "Game ended, not yet submitted" : "Upcoming game"}</h2>
        {game ? (
          <>
            <div>
              <p className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{game.home_away === "home" ? "vs" : "@"} {game.opponent}</p>
              <p className="muted mt-2">{fmtDateTime(game.starts_at, tz)} · {game.location || "Location to be set"}</p>
            </div>
            <div className="mx-auto flex max-w-md gap-2">
              <Link href={`${base}/games/${game.id}`} className="btn flex-1">{game.stage === "live" ? "Follow live" : "Game page"}</Link>
              {can(ctx.roles, "game.setup") && game.stage === "scheduled" && dayKey(game.starts_at, tz) <= today &&
                <Link href={`${base}/games/${game.id}/setup`} className="btn btn-primary flex-1">Start tracking</Link>}
            </div>
          </>
        ) : <p className="muted">No game scheduled. Games appear here once they're on the calendar.</p>}
      </section>

      <section className="card space-y-2">
        <h2>Attendance</h2>
        {nextEvent ? (
          <>
            <Link href={`${base}/events/${nextEvent.id}`} className="link">{nextEvent.title}, {fmtDateTime(nextEvent.starts_at, tz)}</Link>
            {mine.map((p) => (
              <form key={p.id} action={answer.bind(null, team, nextEvent.id, p.id)} className="flex items-center gap-2">
                <span className="flex-1">{p.name}</span>
                {["yes", "no", "maybe"].map((v) => (
                  <button key={v} name="answer" value={v} aria-pressed={p.answer === v} className={`btn btn-small capitalize ${p.answer === v ? "btn-primary" : ""}`}>{v}</button>
                ))}
              </form>
            ))}
          </>
        ) : <p className="muted">Nothing coming up.</p>}
      </section>

      <section className="card space-y-3">
        <h2>Team record <span className="muted font-normal">{ctx.season.name}</span></h2>
        <dl className="grid grid-cols-4 gap-2 text-center">
          {([["Wins", totals.W], ["Losses", totals.L], ["Ties", totals.T], ["OT losses", totals.OTL]] as const).map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse"><dt className="text-xs text-soft">{label}</dt><dd className="text-3xl font-bold tabular-nums">{n}</dd></div>
          ))}
        </dl>
      </section>

      <section className={`card space-y-1 ${prep ? "" : "md:col-span-2"}`}>
        <h2>Previous games</h2>
        {played.slice(0, 5).map((g) => (
          <Link key={g.id} href={`${base}/games/${g.id}/roster`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-tint">
            <ResultBadge result={g.result} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{g.home_away === "home" ? "vs" : "@"} {g.opponent}</span><span className="muted">{fmtDate(g.starts_at, tz)}</span></span>
            <span className="text-lg font-bold tabular-nums">{g.score.us}–{g.score.them}</span>
          </Link>
        ))}
        {!played.length && <p className="muted">Finished games appear here after they're locked.</p>}
        {played.length > 5 && <Link className="link" href={`${base}/games`}>All games</Link>}
      </section>

      {prep && <Prep prep={prep} base={base} tz={tz} />}
    </div>
  );
}
