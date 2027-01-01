import { createHash } from "node:crypto";
import { one, q, type Queryable } from "@/lib/db";

/** Thrown inside a transaction to undo it and tell the person why. */
export class Refused extends Error {}

const LIMITS = { sign_in_email: 10, sign_in_ip: 30, signup_ip: 10, join_ip: 10 };
export const TOO_MANY = "Too many tries. Wait 15 minutes and try again.";

/**
 * Counts a try before the password or code is checked, so sending many at once doesn't get around the limit.
 * Returns null if there have been too many. Otherwise call the result once the check passes, to take the try back.
 */
export async function countTry(kind: keyof typeof LIMITS, key: string): Promise<(() => Promise<void>) | null> {
  await q("delete from auth_attempt where at < now() - interval '1 day'");
  const { id } = (await one<{ id: string }>("insert into auth_attempt (kind, key) values ($1,$2) returning id", [kind, key]))!;
  const undo = async () => { await q("delete from auth_attempt where id = $1", [id]); };
  const { n } = (await one<{ n: number }>(
    "select count(*)::int as n from auth_attempt where kind = $1 and key = $2 and at > now() - interval '15 minutes'", [kind, key]))!;
  if (n <= LIMITS[kind]) return undo;
  // Refused tries aren't kept, so trying again too soon doesn't make the wait longer.
  await undo();
  return null;
}

/** Sign-up codes ignore case, spaces and dashes. scripts/account-tools.mjs must do the same. */
export const hashCode = (code: string) => createHash("sha256").update(code.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");

const UNUSED = "code_hash = $1 and used_at is null and revoked_at is null and expires_at > now()";

export const codeWorks = async (code: string) => !!(await one(`select 1 from signup_code where ${UNUSED}`, [hashCode(code)]));

export async function createAccount(tx: Queryable, email: string, name: string, passwordHash: string): Promise<string> {
  const user = (await tx.query<{ id: string }>(
    "insert into users (email, display_name) values ($1,$2) on conflict (email) do nothing returning id", [email, name])).rows[0];
  if (!user) throw new Refused("This address already has an account.");
  await tx.query("insert into user_password (user_id, hash) values ($1,$2)", [user.id, passwordHash]);
  return user.id;
}

/** Uses up the code and gives the person their own club. */
export async function startClub(tx: Queryable, code: string, userId: string, name: string) {
  const used = await tx.query(`update signup_code set used_at = now(), used_by = $2 where ${UNUSED} returning id`, [hashCode(code), userId]);
  if (!used.rows.length) throw new Refused("That code isn't valid. Ask for a new one.");
  const club = (await tx.query<{ id: string }>("insert into client (name) values ($1) returning id", [`${name}'s teams`])).rows[0];
  await tx.query("insert into client_owner values ($1,$2)", [club.id, userId]);
}

/** Also signs the person out everywhere except `keepSession`, and cancels any password links. */
export async function setPassword(tx: Queryable, userId: string, passwordHash: string, keepSession: string | null = null) {
  await tx.query(`insert into user_password (user_id, hash) values ($1,$2)
                  on conflict (user_id) do update set hash = excluded.hash, changed_at = now()`, [userId, passwordHash]);
  await tx.query("delete from session where user_id = $1 and token_hash is distinct from $2", [userId, keepSession]);
  await tx.query("delete from password_link where user_id = $1", [userId]);
}

/** Who a password link is for. Undefined if it was used, replaced or is too old. */
export const linkOwner = (tokenHash: string) => one<{ id: string; email: string; display_name: string }>(
  "select u.id, u.email, u.display_name from password_link l join users u on u.id = l.user_id where l.token_hash = $1 and l.expires_at > now()",
  [tokenHash]);
