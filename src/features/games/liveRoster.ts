import { seesStatsOf, type StatKey } from "@/lib/permissions";
import { faceoffZones, type computeGame, type ZoneRecord } from "@/sports/hockey/stats";
import type { ViewPlayer } from "./types";

/** One player's line in a game. Stats the viewer may not see are missing, not blank. */
export interface LiveRow {
  id: string; name: string; number?: number | null; position?: string | null; goalie: boolean;
  /** The viewer only sees their own players' stats, and this isn't one of them. */
  hidden?: boolean;
  goals?: number; assists?: number; points?: number; plusMinus?: number;
  faceoffs?: { won: number; lost: number; drawn: number; zones: ZoneRecord };
  shotsAgainst?: number; goalsAgainst?: number;
}

/** Everyone who dressed or recorded something, with the hidden stats removed here on the server. */
export function liveRoster(ctx: { visible: ReadonlySet<StatKey>; ownStatsOnly: boolean; playerIds: string[] }, players: ViewPlayer[], dressed: string[], stats: ReturnType<typeof computeGame>): LiveRow[] {
  const v = ctx.visible;
  const zones = faceoffZones(stats.events);
  return players.flatMap((p) => {
    const t = stats.skaters[p.id], g = stats.goalies[p.id];
    if (!t && !g && !dressed.includes(p.id)) return [];
    const goalie = p.position === "G";
    const row: LiveRow = { id: p.id, name: p.name, goalie };
    if (v.has("number")) row.number = p.number;
    if (v.has("position")) row.position = p.position;
    if (!seesStatsOf(ctx, p.id)) return [{ ...row, hidden: true }];
    if (goalie) {
      // Goalie stats follow the Goals setting, like the roster page.
      if (v.has("goals")) Object.assign(row, { shotsAgainst: g?.shotsAgainst ?? 0, goalsAgainst: g?.goalsAgainst ?? 0 });
      return [row];
    }
    if (v.has("goals")) row.goals = t?.goals ?? 0;
    if (v.has("assists")) row.assists = t?.assists ?? 0;
    if (v.has("points")) row.points = (t?.goals ?? 0) + (t?.assists ?? 0);
    if (v.has("plusMinus")) row.plusMinus = (t?.plus ?? 0) - (t?.minus ?? 0);
    // Won and lost give away the percentage, so they follow the Faceoff % setting.
    if (v.has("faceoffPct"))
      row.faceoffs = { won: t?.fow ?? 0, lost: t?.fol ?? 0, drawn: t?.fod ?? 0, zones: zones[p.id] ?? { offensive: [0, 0], neutral: [0, 0], defensive: [0, 0] } };
    return [row];
  });
}
