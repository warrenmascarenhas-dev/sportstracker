// Local test sign-in only: no passwords, and it refuses anything that isn't this computer.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isUuid, one } from "./db";

const COOKIE = "st_session";

function secret() {
  const dir = path.join(process.cwd(), ".data");
  const file = path.join(dir, "secret");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return fs.readFileSync(file, "utf8");
}

const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("hex");

export async function isLocalRequest() {
  const host = (await headers()).get("host") ?? "";
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

export async function startSession(userId: string) {
  const body = `${userId}.${Date.now() + 30 * 86_400_000}`;
  (await cookies()).set(COOKIE, `${body}.${sign(body)}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86_400 });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export interface User {
  id: string; email: string; display_name: string;
  notify_practice: boolean; notify_game: boolean; notify_events: boolean;
}

export async function getUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw || !(await isLocalRequest())) return null;
  const [id, exp, mac] = raw.split(".");
  if (!mac || !isUuid(id) || Number(exp) < Date.now()) return null;
  const expected = Buffer.from(sign(`${id}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return (await one<User>("select * from users where id = $1", [id])) ?? null;
}

export async function requireUser(next?: string): Promise<User> {
  const user = await getUser();
  if (!user) redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  return user;
}
