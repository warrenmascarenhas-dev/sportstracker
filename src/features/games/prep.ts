import { q, one } from "@/lib/db";
import type { TeamContext } from "@/lib/context";
import { can, seesStatsOf } from "@/lib/permissions";
import { computeGame } from "@/sports/hockey/stats";
import { playedGames, record, recordText } from "../stats";
import { goalieSet, loadEvents, rosterPlayers } from "./server";

/** Game prep for the next scheduled opponent, already limited to what this person may see. */
export async function gamePrep(ctx: TeamContext) {
  const next = await one<{ opponent_id: string; opponent: string }>(
    `select o.id as opponent_id, o.name as opponent from game g join event e on e.id = g.event_id join opponent o on o.id = g.opponent_id
     where g.team_id = $1 and g.stage = 'scheduled' and e.status = 'scheduled' and e.starts_at > now() - interval '12 hours'
     order by e.starts_at limit 1`, [ctx.team.id]);
  if (!next) return null;
  const played = await playedGames(ctx.season.id);
  const against = played.filter((g) => g.opponent_id === next.opponent_id);
  const players = await rosterPlayers(ctx.season.id);
  const goalies = goalieSet(players);
  const statsFor = async (games: typeof played) =>
    Promise.all(games.map(async (g) => computeGame(await loadEvents(g.id), g.lineup, goalies)));
  const vs = await statsFor(against);
  const lastGame = (await statsFor(played.slice(0, 1)))[0];
  const show = (k: "goals" | "assists" | "plusMinus") => ctx.visible.has(k);

  // Only positive facts, and only from stats this person may see.
  const highlights = players.filter((p) => !goalies.has(p.id) && seesStatsOf(ctx, p.id)).flatMap((p) => {
    const sum = (k: "goals" | "assists" | "plus" | "minus") => vs.reduce((n, s) => n + (s.skaters[p.id]?.[k] ?? 0), 0);
    const lines: string[] = [];
    const g = show("goals") ? sum("goals") : 0, a = show("assists") ? sum("assists") : 0;
    if (g + a > 0) {
      const what = [g && `${g} goal${g > 1 ? "s" : ""}`, a && `${a} assist${a > 1 ? "s" : ""}`].filter(Boolean).join(" and ");
      lines.push(`${what} in ${against.length} game${against.length > 1 ? "s" : ""} against the ${next.opponent}`);
    }
    if (show("plusMinus") && sum("plus") > sum("minus")) lines.push(`Plus player against the ${next.opponent} this season`);
    const last = lastGame?.skaters[p.id];
    if (show("plusMinus") && last && last.plus > last.minus) lines.push("Plus player in the last game");
    return lines.length ? [{ id: p.id, name: p.name, lines }] : [];
  });

  const last = against[0];
  const scorers = last && vs[0]
    ? players.filter((p) => vs[0].skaters[p.id]?.goals).map((p) => `${p.name}${vs[0].skaters[p.id].goals > 1 ? ` (${vs[0].skaters[p.id].goals})` : ""}`)
    : [];
  const notes = can(ctx.roles, "game.notes")
    ? await q<{ body: string; author: string; starts_at: Date }>(
        `select n.body, u.display_name as author, e.starts_at from game_note n join game g on g.id = n.game_id
         join event e on e.id = g.event_id join users u on u.id = n.author_id
         where g.team_id = $1 and g.opponent_id = $2 order by e.starts_at desc`, [ctx.team.id, next.opponent_id])
    : [];
  return {
    opponent: next.opponent, played: against.length, record: recordText(record(against)), highlights, notes,
    last: last ? { id: last.id, at: last.starts_at, score: last.score, result: last.result, scorers } : null,
  };
}
