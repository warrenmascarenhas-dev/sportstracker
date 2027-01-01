// Who is signed in. The cookie holds a random token and the database only its hash, so a session can be ended from here.
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, q } from "./db";

const COOKIE = "st_session";
const DAYS = 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function isLocalRequest() {
  const host = (await headers()).get("host") ?? "";
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

/** Picking a sample person without a password: only on this computer, and never with the shared database. */
export const testSignInAllowed = async () => !process.env.DATABASE_URL && (await isLocalRequest());

/** The visitor's network address, for limiting guesses. Vercel sets this header itself, so it can't be faked there. */
export async function networkAddress() {
  return (process.env.VERCEL && (await headers()).get("x-forwarded-for")?.split(",")[0].trim()) || "local";
}

/** The hash of this device's session, or null if it has none. */
export async function sessionHash() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? hash(token) : null;
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await q("delete from session where expires_at < now() or token_hash = $1", [await sessionHash()]);
  await q("insert into session (token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))", [hash(token), userId, DAYS]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: !(await isLocalRequest()), path: "/", maxAge: DAYS * 86_400 });
}

export async function endSession() {
  await q("delete from session where token_hash = $1", [await sessionHash()]);
  (await cookies()).delete(COOKIE);
}

export interface User {
  id: string; email: string; display_name: string;
  notify_practice: boolean; notify_game: boolean; notify_events: boolean;
}

export async function getUser(): Promise<User | null> {
  const token = await sessionHash();
  if (!token) return null;
  return (await one<User>("select u.* from session s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()", [token])) ?? null;
}

export async function requireUser(next?: string): Promise<User> {
  const user = await getUser();
  if (!user) redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  return user;
}
