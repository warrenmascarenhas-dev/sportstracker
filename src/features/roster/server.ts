import type { TeamContext } from "@/lib/context";
import { q } from "@/lib/db";
import type { StatKey } from "@/lib/permissions";
import { emptySkater, pct } from "@/sports/hockey/stats";
import { attendanceTotals, seasonTotals } from "../stats";

export interface RosterRow {
  id: string; name: string; goalie: boolean; position: string;
  values: Partial<Record<StatKey | "games" | "shotsAgainst" | "goalsAgainst" | "savePct", string | number>>;
}

/** Hidden stats are left out here on the server, so they never reach the browser. */
export async function rosterRows(ctx: TeamContext, includeInactive = false): Promise<RosterRow[]> {
  const players = await q<{ id: string; name: string; position: string; number: number | null; shoots: string | null }>(
    `select p.id, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name as name, r.position, r.jersey_number as number, p.shoots
     from roster_entry r join player p on p.id = r.player_id where r.season_id = $1 and (r.active or $2)
     order by r.jersey_number nulls last, p.last_name`, [ctx.season.id, includeInactive]);
  const [totals, attendance] = await Promise.all([seasonTotals(ctx.season.id), attendanceTotals(ctx.season.id)]);
  const v = ctx.visible;
  return players.map((p) => {
    const t = totals[p.id] ?? { ...emptySkater(), games: 0, shotsAgainst: 0, goalsAgainst: 0 };
    const a = attendance[p.id];
    const percent = (n: number | null) => (n === null ? "–" : `${n}%`);
    const values: RosterRow["values"] = {};
    const set = (key: StatKey, value: string | number) => { if (v.has(key)) values[key] = value; };
    const goalie = p.position === "G";
    set("number", p.number ?? "–");
    set("position", p.position);
    set("shoots", p.shoots ?? "–");
    set("attendancePct", percent(a ? pct(a.attended, a.counted) : null));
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
      set("plusMinus", t.plus - t.minus);
      set("faceoffPct", percent(pct(t.fow, t.fow + t.fol)));
    }
    return { id: p.id, name: p.name, goalie, position: p.position, values };
  });
}
