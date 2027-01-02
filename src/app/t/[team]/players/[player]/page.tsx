import { notFound } from "next/navigation";
import Link from "next/link";
import { Flash, OwnStatsNote, type Search } from "@/components/ui";
import { savePlayer } from "@/features/roster/actions";
import { PlayerFields } from "@/features/roster/PlayerFields";
import { importedPlayers, rosterRows } from "@/features/roster/server";
import { teamContext } from "@/lib/context";
import { one, q } from "@/lib/db";
import { can, seesStatsOf, STATS } from "@/lib/permissions";
import { fmtDate } from "@/lib/time";

export default async function Player({ params, searchParams }: { params: Promise<{ team: string; player: string }>; searchParams: Search }) {
  const { team, player } = await params;
  const search = await searchParams;
  const ctx = await teamContext(team);
  const row = (await rosterRows(ctx, true)).find((r) => r.id === player);
  if (!row) notFound();
  const info = await one<{ first_name: string; last_name: string; preferred_name: string | null; shoots: string | null; jersey_number: number | null; position: string; active: boolean }>(
    `select p.first_name, p.last_name, p.preferred_name, p.shoots, r.jersey_number, r.position, r.active
     from player p join roster_entry r on r.player_id = p.id where p.id = $1 and r.season_id = $2`, [player, ctx.season.id]);
  const manager = can(ctx.roles, "roster.edit");
  const own = ctx.playerIds.includes(player);
  const seen = seesStatsOf(ctx, player);
  const games = !seen ? [] : await q<{ id: string; opponent: string; starts_at: Date; stats: any }>(
    `select g.id, o.name as opponent, e.starts_at, s.stats from player_game_stats s join game g on g.id = s.game_id
     join event e on e.id = g.event_id join opponent o on o.id = g.opponent_id
     where s.player_id = $1 and g.stage = 'locked' and e.season_id = $2 order by e.starts_at desc`, [player, ctx.season.id]);
  const imported = seen && (await importedPlayers(ctx.season.id)).includes(player);
  const v = ctx.visible;
  return (
    <>
      <h1>{row.name}</h1>
      <Flash error={search.error} message={search.message} />
      {!seen && <OwnStatsNote linked={ctx.playerIds.length > 0} />}
      <dl className="card grid grid-cols-3 gap-4 sm:grid-cols-4">
        {STATS.filter((s) => v.has(s.key) && row.values[s.key] !== undefined).map((s) => (
          <div key={s.key}><dt className="muted">{s.label}</dt><dd className="text-2xl font-bold tabular-nums">{row.values[s.key]}</dd></div>
        ))}
      </dl>
      {imported && <p className="muted">Totals include imported stats, which aren't in the game list.</p>}
      {games.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Game</th>{row.goalie ? <><th>SA</th><th>GA</th></> : <>{v.has("goals") && <th>G</th>}{v.has("assists") && <th>A</th>}{v.has("plusMinus") && <th>+/−</th>}</>}</tr></thead>
            <tbody>
              {games.map((g) => (
                <tr key={g.id}>
                  <td><Link className="link" href={`/t/${team}/games/${g.id}/roster`}>{fmtDate(g.starts_at, ctx.team.time_zone)} {g.opponent}</Link></td>
                  {row.goalie ? <><td>{v.has("goals") ? (g.stats.shotsAgainst ?? 0) : "–"}</td><td>{v.has("goals") ? (g.stats.goalsAgainst ?? 0) : "–"}</td></>
                    : <>{v.has("goals") && <td>{g.stats.goals ?? 0}</td>}{v.has("assists") && <td>{g.stats.assists ?? 0}</td>}{v.has("plusMinus") && <td>{(g.stats.plus ?? 0) - (g.stats.minus ?? 0)}</td>}</>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(manager || own) && info && (
        <form action={savePlayer.bind(null, team, player)} className="card space-y-3">
          <h2>Edit profile</h2>
          <label className="label">Preferred name<input className="input" name="preferred_name" defaultValue={info.preferred_name ?? ""} /></label>
          {manager && (
            <>
              <PlayerFields player={info} />
              <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={info.active} />Active on the roster</label>
            </>
          )}
          <button className="btn btn-primary w-full">Save</button>
        </form>
      )}
    </>
  );
}
