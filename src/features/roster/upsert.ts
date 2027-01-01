import { one, q } from "@/lib/db";
import type { PlayerRow } from "./actions";

/** Adds a player, or updates the one with the same id or name. Returns the player's id. */
export async function upsertPlayer(teamId: string, seasonId: string, p: PlayerRow, playerId?: string) {
  const existing = playerId
    ? await one<{ id: string }>("select id from player where id = $1 and team_id = $2", [playerId, teamId])
    : await one<{ id: string }>("select id from player where team_id = $1 and lower(first_name) = lower($2) and lower(last_name) = lower($3)",
        [teamId, p.first_name, p.last_name]);
  if (p.jersey_number != null) {
    const taken = await one(
      "select 1 from roster_entry where season_id = $1 and jersey_number = $2 and active and player_id is distinct from $3::uuid",
      [seasonId, p.jersey_number, existing?.id ?? null]);
    if (taken) throw new Error(`Number ${p.jersey_number} is already taken (${p.first_name} ${p.last_name}).`);
  }
  let id = existing?.id;
  if (id) await q("update player set first_name = $2, last_name = $3, shoots = $4 where id = $1", [id, p.first_name, p.last_name, p.shoots]);
  else id = (await one<{ id: string }>("insert into player (team_id, first_name, last_name, shoots) values ($1,$2,$3,$4) returning id",
    [teamId, p.first_name, p.last_name, p.shoots]))!.id;
  await q(`insert into roster_entry (season_id, player_id, jersey_number, position) values ($1,$2,$3,$4)
           on conflict (season_id, player_id) do update set jersey_number = excluded.jersey_number, position = excluded.position`,
    [seasonId, id, p.jersey_number, p.position]);
  return id;
}
