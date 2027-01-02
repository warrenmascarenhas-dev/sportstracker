import type { User } from "@/lib/auth";
import { loadAccess } from "@/lib/context";
import { q } from "@/lib/db";

/** Teams someone is on without owning them, and whether they're waiting to be let into another. */
export async function joinedTeams(userId: string) {
  const rows = await q<{ id: string; name: string; status: string }>(
    `select t.id, t.name, m.status from membership m join team t on t.id = m.team_id
     where m.user_id = $1 and m.status in ('active','pending') and t.archived_at is null
       and not exists (select 1 from client_owner c where c.client_id = t.client_id and c.user_id = $1) order by t.name`, [userId]);
  return { teams: rows.filter((r) => r.status === "active"), waiting: rows.some((r) => r.status === "pending") };
}

/** Every team someone can open: the ones they own and the ones they've been let into. */
export const openTeams = (userId: string) => q<{ id: string; name: string }>(
  `select t.id, t.name from team t where t.archived_at is null and (
     exists (select 1 from client_owner c where c.client_id = t.client_id and c.user_id = $1)
     or exists (select 1 from membership m where m.team_id = t.id and m.user_id = $1 and m.status = 'active')) order by t.name, t.id`, [userId]);

/** The team whose menu to show on a page outside any team: the one they came from, or their only one. */
export async function menuTeam(user: User, cameFrom?: string) {
  const asked = cameFrom && (await loadAccess(user, cameFrom));
  if (asked) return asked;
  const teams = await openTeams(user.id);
  return teams.length === 1 ? loadAccess(user, teams[0].id) : null;
}
