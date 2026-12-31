import Link from "next/link";
import { Flash, type Search } from "@/components/ui";
import { playedGames, record, recordText } from "@/features/stats";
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
  return (
    <>
      <Flash error={error} />
      <section className="card space-y-2">
        <h2>{game?.stage === "live" ? "Live game" : game?.stage === "ended" ? "Game ended, not yet submitted" : "Upcoming game"}</h2>
        {game ? (
          <>
            <p className="text-lg font-medium">{game.home_away === "home" ? "vs" : "@"} {game.opponent}</p>
            <p className="muted">{fmtDateTime(game.starts_at, tz)} · {game.location || "Location to be set"}</p>
            <div className="flex gap-2">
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

      <section className="card"><h2>Team record</h2><p className="text-2xl font-semibold tabular-nums">{recordText(record(played))}</p><p className="muted">Wins, losses, ties, overtime losses · {ctx.season.name}</p></section>

      <section className="card space-y-1">
        <h2>Previous games</h2>
        {played.slice(0, 5).map((g) => (
          <Link key={g.id} href={`${base}/games/${g.id}/roster`} className="flex justify-between py-1">
            <span>{fmtDate(g.starts_at, tz)} {g.home_away === "home" ? "vs" : "@"} {g.opponent}</span>
            <span className="font-medium tabular-nums">{g.result} {g.score.us}–{g.score.them}</span>
          </Link>
        ))}
        {!played.length && <p className="muted">Finished games appear here after they're locked.</p>}
        {played.length > 5 && <Link className="link" href={`${base}/games`}>All games</Link>}
      </section>

      {prep && <Prep prep={prep} base={base} tz={tz} />}
    </>
  );
}
