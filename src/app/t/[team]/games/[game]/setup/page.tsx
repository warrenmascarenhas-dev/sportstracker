import { notFound } from "next/navigation";
import { Flash, type Search } from "@/components/ui";
import { saveSetup } from "@/features/games/actions";
import { GAME_SELECT, goalieSet, loadGame, rosterPlayers, type Game } from "@/features/games/server";
import { requireTeam } from "@/lib/context";
import { one, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey, fmtDateTime } from "@/lib/time";

export default async function Setup({ params, searchParams }: { params: Promise<{ team: string; game: string }>; searchParams: Search }) {
  const { team, game: gameId } = await params;
  const { error, message, copy } = await searchParams;
  const ctx = await requireTeam(team, "game.setup");
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const tz = ctx.team.time_zone;
  const players = await rosterPlayers(game.season_id);
  const goalies = goalieSet(players);
  const previous = await one<Game>(`${GAME_SELECT} where g.team_id = $1 and g.lineup is not null and g.id <> $2 and e.starts_at < $3 order by e.starts_at desc limit 1`,
    [team, gameId, game.starts_at]);
  const lineup = copy ? previous?.lineup : game.lineup;
  const saidNo = new Set((await q<{ player_id: string }>("select player_id from attendance where event_id = $1 and answer = 'no'", [game.event_id])).map((r) => r.player_id));
  const contributors = await q<{ id: string; name: string }>(
    "select u.id, u.display_name as name from membership m join users u on u.id = m.user_id where m.team_id = $1 and m.status = 'active' and 'contributor' = any(m.roles)", [team]);
  const assigned = await q<{ stat: string; user_id: string }>("select stat, user_id from tracker_assignment where game_id = $1", [gameId]);
  const skaters = players.filter((p) => !goalies.has(p.id));
  const canStart = game.stage === "scheduled" && game.event_status === "scheduled" && dayKey(new Date(), tz) >= dayKey(game.starts_at, tz);
  const slot = (name: string, value: string | undefined, label: string) => (
    <select key={name} name={name} defaultValue={value ?? ""} aria-label={label} className="input">
      <option value="">–</option>
      {skaters.map((p) => <option key={p.id} value={p.id}>#{p.number} {p.name} ({p.position})</option>)}
    </select>
  );
  return (
    <>
      <h1>Lineup: vs {game.opponent}</h1>
      <p className="muted">{fmtDateTime(game.starts_at, tz)} · {game.home_away} · {game.location}</p>
      <Flash error={error} message={message} />
      {previous && <a className="link" href="?copy=1">Copy lines from the last game</a>}
      {/* The key makes the fields reset when lines are copied. */}
      <form key={copy ?? "current"} action={saveSetup.bind(null, team, gameId)} className="space-y-4">
        <fieldset className="card">
          <legend className="font-medium">Dressed players</legend>
          <div className="grid grid-cols-2 gap-1">
            {players.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="dressed" value={p.id} defaultChecked={lineup ? lineup.dressed.includes(p.id) : !saidNo.has(p.id)} />
                #{p.number} {p.name} {p.position}{saidNo.has(p.id) && <span className="badge">said no</span>}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="card space-y-2">
          <h2>Forward lines</h2>
          {[0, 1, 2, 3].map((n) => (
            <div key={n}><span className="muted">Line {n + 1}</span><div className="grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => slot(`line${n}-${i}`, lineup?.lines[n]?.[i], `Line ${n + 1}, forward ${i + 1}`))}</div></div>
          ))}
          <h2>Defense pairs</h2>
          {[0, 1, 2].map((n) => (
            <div key={n}><span className="muted">Pair {n + 1}</span><div className="grid grid-cols-2 gap-2">{[0, 1].map((i) => slot(`pair${n}-${i}`, lineup?.pairs[n]?.[i], `Pair ${n + 1}, defender ${i + 1}`))}</div></div>
          ))}
          <p className="muted">Incomplete lines are allowed. Anyone not placed appears under "Other".</p>
        </div>
        {can(ctx.roles, "game.assign") && (
          <div className="card space-y-2">
            <h2>Trackers</h2>
            {["goals", "shots", "faceoffs"].map((s) => (
              <label key={s} className="label capitalize">{s}
                <select name={`tracker-${s}`} className="input" defaultValue={assigned.find((a) => a.stat === s)?.user_id ?? ""}>
                  <option value="">Owner or Admin</option>
                  {contributors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
        {game.stage === "scheduled" && (
          <label className="label card">Starting goalie
            <select name="goalie" className="input">{players.filter((p) => goalies.has(p.id)).map((p) => <option key={p.id} value={p.id}>#{p.number} {p.name}</option>)}</select>
          </label>
        )}
        <div className="flex gap-2">
          <button className="btn flex-1" name="intent" value="save">Save lineup</button>
          {game.stage === "scheduled" && <button className="btn btn-primary flex-1" name="intent" value="start" disabled={!canStart}>Start tracking</button>}
        </div>
        {game.stage === "scheduled" && !canStart && <p className="muted">Start tracking opens on game day.</p>}
      </form>
    </>
  );
}
