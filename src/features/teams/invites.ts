import { createHash, randomBytes } from "node:crypto";
import { one, q } from "@/lib/db";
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
