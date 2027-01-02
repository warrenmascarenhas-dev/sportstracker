// Season totals, records and attendance. Pages must pass results through the visibility rules.
import { q } from "@/lib/db";
import { computeGame, emptySkater, gameResult, type Result, type Skater, type UnitStat, type Strength } from "@/sports/hockey/stats";
import { GAME_SELECT, goalieSet, loadEvents, rosterPlayers, type Game } from "./games/server";

/** `extraPlusMinus` comes from an import that gave one plus/minus number, without its plus and minus. */
export interface SeasonLine extends Skater { games: number; shotsAgainst: number; goalsAgainst: number; extraPlusMinus: number }

export const emptyLine = (): SeasonLine => ({ ...emptySkater(), games: 0, shotsAgainst: 0, goalsAgainst: 0, extraPlusMinus: 0 });


/** Locked games, plus any stats imported for the season. */
export async function seasonTotals(seasonId: string): Promise<Record<string, SeasonLine>> {
  const rows = await q<{ player_id: string; stats: Partial<SeasonLine>; imported: boolean }>(
    `select s.player_id, s.stats, false as imported from player_game_stats s
     join game g on g.id = s.game_id join event e on e.id = g.event_id
     where g.stage = 'locked' and e.season_id = $1
     union all select player_id, stats, true from imported_stats where season_id = $1`, [seasonId]);
  const out: Record<string, SeasonLine> = {};
  for (const { player_id, stats, imported } of rows) {
    const t = (out[player_id] ??= emptyLine());
    t.games += imported ? Number(stats.games ?? 0) : 1;
    for (const k of Object.keys(t) as (keyof SeasonLine)[]) if (k !== "games") t[k] += Number(stats[k] ?? 0);
  }
  return out;
}

/** Events attended out of those that have ended while the player was on the roster. */
export async function attendanceTotals(seasonId: string): Promise<Record<string, { attended: number; counted: number }>> {
  const rows = await q<{ player_id: string; attended: number; counted: number }>(
    `select r.player_id,
       count(e.id)::int as counted,
       count(e.id) filter (where coalesce(a.actual, case when a.answer = 'yes' then 'attended' else 'absent' end) = 'attended')::int as attended
     from roster_entry r
     join event e on e.season_id = r.season_id and e.status = 'scheduled' and e.ends_at < now()
       and e.starts_at >= r.active_from and (r.active_to is null or e.starts_at <= r.active_to)
     left join attendance a on a.event_id = e.id and a.player_id = r.player_id
     where r.season_id = $1 group by r.player_id`, [seasonId]);
  return Object.fromEntries(rows.map((r) => [r.player_id, r]));
}

export interface PlayedGame extends Game { score: { us: number; them: number }; result: Result }

/** Locked games in a season, newest first. */
export async function playedGames(seasonId: string): Promise<PlayedGame[]> {
  const games = await q<Game>(`${GAME_SELECT} where e.season_id = $1 and g.stage = 'locked' order by e.starts_at desc`, [seasonId]);
  return Promise.all(games.map(async (g) => {
    const s = computeGame(await loadEvents(g.id), g.lineup);
    return { ...g, score: s.score, result: gameResult(s.score, s.overtime, g.shootout_winner) };
  }));
}

export function record(games: { result: Result }[]) {
  const n = (r: Result) => games.filter((g) => g.result === r).length;
  return { W: n("W"), L: n("L"), T: n("T"), OTL: n("OTL") };
}

export const recordText = (r: ReturnType<typeof record>) => `${r.W}-${r.L}-${r.T}-${r.OTL}`;

export async function lineTotals(seasonId: string, strength?: Strength) {
  const games = await q<Game>(`${GAME_SELECT} where e.season_id = $1 and g.stage = 'locked'`, [seasonId]);
  const goalies = goalieSet(await rosterPlayers(seasonId));
  const totals = new Map<string, UnitStat>();
  for (const g of games) {
    const events = (await loadEvents(g.id)).filter((e) => !strength || e.type !== "goal" || e.strength === strength);
    for (const u of computeGame(events, g.lineup, goalies).units) {
      const key = u.kind + [...u.players].sort().join();
      const t = totals.get(key) ?? { ...u, goalsFor: 0, goalsAgainst: 0 };
      t.goalsFor += u.goalsFor;
      t.goalsAgainst += u.goalsAgainst;
      totals.set(key, t);
    }
  }
  return [...totals.values()].sort((a, b) => b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst));
}
