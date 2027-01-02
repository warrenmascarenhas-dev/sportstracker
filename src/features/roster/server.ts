import type { TeamContext } from "@/lib/context";
import { q } from "@/lib/db";
import { seesStatsOf, type StatKey } from "@/lib/permissions";
import { gameStatRows, pct } from "@/sports/hockey/stats";
import { goalieSet, loadEvents, rosterPlayers, type Game } from "../games/server";
import { attendanceTotals, emptyLine, seasonTotals, type SeasonLine } from "../stats";
import type { StatPlayer } from "./statSheet";

export interface RosterRow {
  id: string; name: string; goalie: boolean; position: string;
  values: Partial<Record<StatKey | "games" | "shotsAgainst" | "goalsAgainst" | "savePct", string | number>>;
  /** The viewer only sees their own players' stats, and this isn't one of them. */
  hidden?: boolean;
  /** Single-game view only, for players who took a faceoff. */
  faceoffs?: { won: number; lost: number; drawn: number };
}

interface Entry { id: string; name: string; position: string; number: number | null; shoots: string | null }

const entries = (seasonId: string, includeInactive: boolean) => q<Entry>(
  `select p.id, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name as name, r.position, r.jersey_number as number, p.shoots
   from roster_entry r join player p on p.id = r.player_id where r.season_id = $1 and (r.active or $2)
   order by r.jersey_number nulls last, p.last_name`, [seasonId, includeInactive]);

const percent = (n: number | null) => (n === null ? "–" : `${n}%`);

/** Hidden stats are left out here on the server, so they never reach the browser. */
function toRow(ctx: TeamContext, p: Entry, t: SeasonLine): RosterRow {
  const v = ctx.visible;
  const values: RosterRow["values"] = {};
  const set = (key: StatKey, value: string | number) => { if (v.has(key)) values[key] = value; };
  const goalie = p.position === "G";
  set("number", p.number ?? "–");
  set("position", p.position);
  set("shoots", p.shoots ?? "–");
  if (!seesStatsOf(ctx, p.id)) return { id: p.id, name: p.name, goalie, position: p.position, values, hidden: true };
  if (goalie) {
    // The goalie table follows the Goals setting.
    if (v.has("goals")) Object.assign(values, {
      games: t.games, shotsAgainst: t.shotsAgainst, goalsAgainst: t.goalsAgainst,
      savePct: percent(pct(t.shotsAgainst - t.goalsAgainst, t.shotsAgainst)),
    });
  } else {
    set("goals", t.goals);
    set("assists", t.assists);
    set("points", t.goals + t.assists);
    set("plus", t.plus);
    set("minus", t.minus);
    set("plusMinus", t.plus - t.minus + t.extraPlusMinus);
    set("faceoffPct", percent(pct(t.fow, t.fow + t.fol)));
  }
  return { id: p.id, name: p.name, goalie, position: p.position, values };
}

/** Season totals for everyone on the roster. */
export async function rosterRows(ctx: TeamContext, includeInactive = false): Promise<RosterRow[]> {
  const [players, totals, attendance] = await Promise.all([
    entries(ctx.season.id, includeInactive), seasonTotals(ctx.season.id), attendanceTotals(ctx.season.id)]);
  return players.map((p) => {
    const row = toRow(ctx, p, totals[p.id] ?? emptyLine());
    const a = attendance[p.id];
    if (ctx.visible.has("attendancePct") && !row.hidden) row.values.attendancePct = percent(a ? pct(a.attended, a.counted) : null);
    return row;
  });
}

/** Players with imported stats in a season. */
export const importedPlayers = async (seasonId: string) =>
  (await q<{ player_id: string }>("select player_id from imported_stats where season_id = $1", [seasonId])).map((r) => r.player_id);

/** What the stats import needs: everyone on the season's roster with the names they go by, and how many games already count. */
export async function statsImportInfo(seasonId: string) {
  const [players, games] = await Promise.all([
    q<StatPlayer>(
      `select p.id, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name as name, r.jersey_number as number,
         json_build_array(p.first_name || ' ' || p.last_name, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name) as names
       from roster_entry r join player p on p.id = r.player_id where r.season_id = $1 order by r.jersey_number nulls last, p.last_name`, [seasonId]),
    q<{ n: number }>("select count(*)::int as n from game g join event e on e.id = g.event_id where e.season_id = $1 and g.stage = 'locked'", [seasonId]),
  ]);
  return { players, trackedGames: games[0].n };
}

/** One game's stats, for the players who played in it, including any who have since left the roster. */
export async function gameRosterRows(ctx: TeamContext, game: Game): Promise<RosterRow[]> {
  const goalies = goalieSet(await rosterPlayers(game.season_id));
  const stats = new Map(gameStatRows(await loadEvents(game.id), game.lineup, goalies));
  return (await entries(game.season_id, true))
    .filter((p) => stats.has(p.id))
    .map((p) => {
      const t: SeasonLine = { ...emptyLine(), ...stats.get(p.id), games: 1 };
      const row = toRow(ctx, p, t);
      // Won and lost give away the percentage, so they follow the Faceoff % setting.
      if (!row.hidden && ctx.visible.has("faceoffPct") && t.fow + t.fol + t.fod > 0) row.faceoffs = { won: t.fow, lost: t.fol, drawn: t.fod };
      return row;
    });
}
