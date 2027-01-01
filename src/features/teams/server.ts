import { q } from "@/lib/db";

/** Teams someone is on without owning them, and whether they're waiting to be let into another. */
export async function joinedTeams(userId: string) {
  const rows = await q<{ id: string; name: string; status: string }>(
    `select t.id, t.name, m.status from membership m join team t on t.id = m.team_id
     where m.user_id = $1 and m.status in ('active','pending') and t.archived_at is null
       and not exists (select 1 from client_owner c where c.client_id = t.client_id and c.user_id = $1) order by t.name`, [userId]);
  return { teams: rows.filter((r) => r.status === "active"), waiting: rows.some((r) => r.status === "pending") };
}
