import { getDb } from "@/lib/db";

// Children before parents. tracker_assignment, attendance and membership_player go with their parent rows.
const OF_TEAM_GAMES = "game_id in (select id from game where team_id = $1)";
const DELETES: [table: string, where: string][] = [
  ["game_note", OF_TEAM_GAMES],
  ["player_game_stats", OF_TEAM_GAMES],
  ["change_log", "team_id = $1"],
  ["game_event", "team_id = $1"],
  ["game", "team_id = $1"],
  ["event", "team_id = $1"],
  ["opponent", "team_id = $1"],
  ["calendar_source", "team_id = $1"],
  ["membership", "team_id = $1"],
  ["imported_stats", "season_id in (select id from season where team_id = $1)"],
  ["roster_entry", "season_id in (select id from season where team_id = $1)"],
  ["invite", "team_id = $1"],
  ["stat_visibility", "team_id = $1"],
  ["team_logo", "team_id = $1"],
  ["player", "team_id = $1"],
  ["season", "team_id = $1"],
  ["team", "id = $1"],
];

/** Removes a team and everything recorded for it, all or nothing. People keep their accounts. */
export async function deleteTeamData(teamId: string, userId: string) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.query("insert into team_deletion (team_id, client_id, name, deleted_by) select id, client_id, name, $2 from team where id = $1", [teamId, userId]);
    for (const [table, where] of DELETES) await tx.query(`delete from ${table} where ${where}`, [teamId]);
  });
}
