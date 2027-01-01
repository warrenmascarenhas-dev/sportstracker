import { createHash, randomBytes } from "node:crypto";
import { one, q, type Queryable } from "@/lib/db";
import type { Role } from "@/lib/permissions";

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** A new personal link. It replaces any unused one for the address and keeps that one's players. */
export async function newInvite(teamId: string, email: string, roles: Role[]) {
  const token = randomBytes(24).toString("base64url");
  const { id } = (await one<{ id: string }>(
    "insert into invite (team_id, email, roles, token_hash, expires_at) values ($1,$2,$3,$4, now() + interval '14 days') returning id",
    [teamId, email, roles, hashToken(token)]))!;
  await q(`insert into invite_player select $3, p.player_id, p.relationship from invite_player p join invite i on i.id = p.invite_id
           where i.team_id = $1 and i.email = $2 and i.used_at is null and i.id <> $3 on conflict do nothing`, [teamId, email, id]);
  await q("update invite set revoked_at = now() where team_id = $1 and email = $2 and used_at is null and id <> $3", [teamId, email, id]);
  return { id, token };
}

const UNUSED = "used_at is null and revoked_at is null and expires_at > now()";

/** A personal invite that can still be used. */
export const findInvite = (token: string) => one<{ team_id: string; name: string; email: string; roles: Role[] }>(
  `select i.team_id, t.name, i.email, i.roles from invite i join team t on t.id = i.team_id where i.token_hash = $1 and ${UNUSED}`, [hashToken(token)]);

/** Uses up the invite and returns its team, or null if it isn't valid for this person. */
export async function acceptInviteAs(tx: Queryable, token: string, user: { id: string; email: string }): Promise<string | null> {
  const invite = (await tx.query<{ id: string; team_id: string; roles: Role[] }>(
    `update invite set used_at = now() where token_hash = $1 and email = $2 and ${UNUSED} returning id, team_id, roles`, [hashToken(token), user.email])).rows[0];
  if (!invite) return null;
  const membership = (await tx.query<{ id: string }>(`insert into membership (team_id, user_id, roles, status) values ($1,$2,$3,'active')
           on conflict (team_id, user_id) do update set status = 'active',
             roles = array(select distinct unnest(case when membership.status = 'active' then membership.roles || excluded.roles else excluded.roles end))
           returning id`, [invite.team_id, user.id, invite.roles])).rows[0];
  await tx.query("insert into membership_player select $1, player_id, relationship from invite_player where invite_id = $2 on conflict do nothing",
    [membership.id, invite.id]);
  return invite.team_id;
}

/** What someone with a team's join link may ask to be. Never Owner, Admin or Coach. */
export const JOIN_ROLES = ["parent", "player", "contributor"];

export const findJoinTeam = (code: string) => one<{ id: string }>("select id from team where join_code = $1 and archived_at is null", [code]);

/** Leaves the person waiting for an Owner or Admin. Changes nothing for someone already on the team. */
export const askToJoin = (tx: Queryable, teamId: string, userId: string, role: string, playerName: string) =>
  tx.query(`insert into membership (team_id, user_id, roles, status, request_note) values ($1,$2,$3,'pending',$4)
           on conflict (team_id, user_id) do update set roles = excluded.roles, status = 'pending', request_note = excluded.request_note
           where membership.status <> 'active'`, [teamId, userId, [role], playerName.slice(0, 100)]);
