import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { requireUser, type User } from "./auth";
import { isUuid, one, q } from "./db";
import { can, ownStatsOnly, visibleStats, type Action, type Role, type StatKey } from "./permissions";

export interface Team { id: string; client_id: string; name: string; sport: string; time_zone: string; join_code: string | null; logo: string | null; own_stats_only: boolean }
export interface Season { id: string; name: string; starts_on: string; ends_on: string }
export interface TeamContext {
  user: User; team: Team; season: Season; roles: Role[]; playerIds: string[]; visible: Set<StatKey>; ownStatsOnly: boolean;
}

/** What this user is on this team. Null if they have no access. */
export async function loadAccess(user: User, teamId: string): Promise<TeamContext | null> {
  if (!isUuid(teamId)) return null;
  const team = await one<Team>("select t.*, l.version as logo from team t left join team_logo l on l.team_id = t.id where t.id = $1 and t.archived_at is null", [teamId]);
  if (!team) return null;
  const owner = await one("select 1 from client_owner where client_id = $1 and user_id = $2", [team.client_id, user.id]);
  const m = await one<{ id: string; roles: Role[] }>(
    "select id, roles from membership where team_id = $1 and user_id = $2 and status = 'active'", [teamId, user.id]);
  const roles: Role[] = [...new Set<Role>([...(owner ? (["owner"] as Role[]) : []), ...(m?.roles ?? [])])];
  if (!roles.length) return null;
  const playerIds = m
    ? (await q<{ player_id: string }>("select player_id from membership_player where membership_id = $1", [m.id])).map((r) => r.player_id)
    : [];
  const season = await one<Season>(
    `select id, name, starts_on::text, ends_on::text from season where team_id = $1
     order by (current_date between starts_on and ends_on) desc, starts_on desc limit 1`, [teamId]);
  const vis = await q<{ stat_key: string; visible: boolean }>("select stat_key, visible from stat_visibility where team_id = $1", [teamId]);
  return {
    user, team, season: season!, roles, playerIds,
    ownStatsOnly: ownStatsOnly(roles, team.own_stats_only),
    visible: visibleStats(roles, Object.fromEntries(vis.map((v) => [v.stat_key, v.visible]))),
  };
}

export const teamContext = cache(async (teamId: string): Promise<TeamContext> => {
  const user = await requireUser(`/t/${teamId}`);
  const ctx = await loadAccess(user, teamId);
  if (!ctx) notFound();
  return ctx;
});

/** For pages and actions that need a particular permission. */
export async function requireTeam(teamId: string, action: Action): Promise<TeamContext> {
  const ctx = await teamContext(teamId);
  if (!can(ctx.roles, action)) redirect(`/t/${teamId}?error=${encodeURIComponent("You don't have permission to do that.")}`);
  return ctx;
}

export function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

export const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
