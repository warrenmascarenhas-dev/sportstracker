// Sign-up codes and password links. Only a hash is saved, so each secret is shown once.
import { createHash, randomBytes, randomInt } from "node:crypto";

const hash = (text) => createHash("sha256").update(text).digest("hex");
// No 0, O, 1, I or L, which are easy to mix up.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export async function newSignupCode(db, note) {
  const code = Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  // Hashed without dashes, the same way as hashCode in src/features/account/server.ts.
  await db.query("insert into signup_code (code_hash, note, expires_at) values ($1,$2, now() + interval '14 days')", [hash(code), note.slice(0, 200)]);
  return code.match(/.{4}/g).join("-");
}

export async function listSignupCodes(db) {
  return (await db.query(
    `select id, note, expires_at, case when used_at is not null then 'used' when revoked_at is not null then 'cancelled'
       when expires_at < now() then 'expired' else 'waiting' end as state
     from signup_code order by created_at desc limit 50`)).rows;
}

export async function cancelSignupCode(db, id) {
  return (await db.query("update signup_code set revoked_at = now() where id::text = $1 and used_at is null and revoked_at is null returning id", [id])).rows.length > 0;
}

/** Returns null if nobody has that address. A new link replaces any earlier one. */
export async function newPasswordLink(db, email) {
  const user = (await db.query("select id from users where email = $1", [email.trim().toLowerCase()])).rows[0];
  if (!user) return null;
  const token = randomBytes(32).toString("base64url");
  await db.query("delete from password_link where user_id = $1", [user.id]);
  await db.query("insert into password_link (token_hash, user_id, expires_at) values ($1,$2, now() + interval '24 hours')", [hash(token), user.id]);
  return token;
}
