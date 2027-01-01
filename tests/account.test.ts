// Sign-up, sign-in, sessions and joining, against a real in-memory database. Only Next.js itself is stubbed.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Each device keeps its own cookies.
const web = vi.hoisted(() => ({ jar: new Map<string, string>(), options: {} as any, headers: {} as Record<string, string> }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (web.jar.has(name) ? { value: web.jar.get(name) } : undefined),
    set: (name: string, value: string, options: unknown) => { web.jar.set(name, value); web.options = options; },
    delete: (name: string) => { web.jar.delete(name); },
  }),
  headers: async () => new Headers(web.headers),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw Object.assign(new Error("redirect"), { url }); },
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as account from "@/features/account/actions";
import * as teams from "@/features/teams/actions";
import { newInvite } from "@/features/teams/invites";
import HomePage from "@/app/home/page";
import SettingsPage from "@/app/settings/page";
import { getUser, networkAddress } from "@/lib/auth";
import { loadAccess } from "@/lib/context";
import { getDb, one, q } from "@/lib/db";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/password";
import { seed } from "@/server/seed";
// @ts-ignore: plain JavaScript, so the commands run without a build
import * as tools from "../scripts/account-tools.mjs";

const GOOD = "violet kettle morning", OTHER = "copper ladder thunder";
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
/** Where an action redirected, or what it returned. */
const run = async (p: Promise<any>): Promise<any> => {
  try { return await p; } catch (e: any) { if (e.url === undefined) throw e; return decodeURIComponent(e.url); }
};
const newDevice = () => (web.jar = new Map());
const db = () => getDb();
const code = async (note = "Test") => tools.newSignupCode(await db(), note) as Promise<string>;
const signUp = (values: Record<string, string>) => run(account.signUp({}, form({ name: "Jamie Fox", password: GOOD, ...values })));
const signIn = (email: string, password: string, next = "/") => run(account.signIn({}, form({ email, password, next })));
const count = async (table: string) => (await one<{ n: number }>(`select count(*)::int as n from ${table}`))!.n;
const userId = async (email: string) => (await one("select id from users where email = $1", [email]))?.id;

let team: string;
beforeAll(async () => {
  await seed(await db());
  team = (await one("select id from team"))!.id;
});
beforeEach(async () => {
  newDevice();
  web.headers = { host: "sportnexiq.test" };
  vi.unstubAllEnvs();
  await q("delete from auth_attempt");
});

describe("passwords", () => {
  it("are salted, and only the right one matches", async () => {
    const [a, b] = [await hashPassword(GOOD), await hashPassword(GOOD)];
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(a).not.toContain(GOOD);
    expect(await verifyPassword(GOOD, a)).toBe(true);
    expect(await verifyPassword(GOOD + " ", a)).toBe(false);
    for (const missing of [null, undefined, "", "rubbish"]) expect(await verifyPassword("", missing)).toBe(false);
    expect(await verifyPassword("cafe\u0301 au lait chaud", await hashPassword("caf\u00e9 au lait chaud"))).toBe(true);
  });

  it("refuses short, common, patterned and personal ones", () => {
    expect(passwordProblem("short one")).toContain("12 characters");
    expect(passwordProblem("x".repeat(5) + GOOD.repeat(10))).toContain("128");
    const about = ["Jamie Fox", "jamiefox@example.com"];
    for (const weak of ["password1234", "P@ssw0rd2026!", "qwertyuiop123", "SportNexIQ2027", "aaaaaaaaaaaa", "abcabcabcabc", "123456789012", "987654321098", "jamie-fox-2027", "jamiefox@example.com"])
      expect(passwordProblem(weak, about), weak).toContain("too easy");
    for (const fine of [GOOD, OTHER, "jamie likes blue skates", "Tr7!kQz9#mLp2w", "839201748562"]) expect(passwordProblem(fine, about), fine).toBe("");
  });
});

describe("signing up as an owner", () => {
  it("creates the account and club, and allows creating a team", async () => {
    const c = await code();
    expect(await signUp({ code: ` ${c.toLowerCase().replaceAll("-", " ")} `, email: "Jamie@Example.com" })).toBe("/home");
    const me = (await getUser())!;
    expect(me).toMatchObject({ email: "jamie@example.com", display_name: "Jamie Fox" });
    expect(web.options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax" });
    expect((await one("select used_by from signup_code where used_at is not null"))!.used_by).toBe(me.id);
    const made = await run(teams.createTeam(form({ name: "Foxes", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" })));
    expect(made).toContain("Team created");
    expect((await loadAccess(me, made.split("/")[2]))!.roles).toEqual(["owner"]);
    expect(await loadAccess(me, team)).toBeNull();
  });

  it("refuses a wrong, used, cancelled or expired code and creates nothing", async () => {
    const [cancelled, expired, used] = [await code("to cancel"), await code("to expire"), await code()];
    const idOf = async (note: string) => (await tools.listSignupCodes(await db())).find((c: any) => c.note === note).id;
    expect(await tools.cancelSignupCode(await db(), await idOf("to cancel"))).toBe(true);
    expect(await tools.cancelSignupCode(await db(), "nonsense")).toBe(false);
    await q("update signup_code set expires_at = now() - interval '1 minute' where id = $1", [await idOf("to expire")]);
    await signUp({ code: used, email: "first@example.com" });
    newDevice();
    const before = [await count("users"), await count("client"), await count("session")];
    for (const c of ["", "AAAA-BBBB-CCCC-DDDD", cancelled, expired, used])
      // The address is taken, but without a good code the page doesn't say so.
      expect((await signUp({ code: c, email: "first@example.com" })).error).toBe("That code isn't valid. Ask for a new one.");
    expect([await count("users"), await count("client"), await count("session")]).toEqual(before);
  });

  it("leaves the code usable after a mistake, and never returns the password", async () => {
    const c = await code(), users = await count("users"), clubs = await count("client");
    const taken = await signUp({ code: c, email: "owner@demo.test" });
    expect(taken.error).toContain("already has an account");
    expect(JSON.stringify(taken)).not.toContain(GOOD);
    expect((await signUp({ code: c, email: "second@example.com", password: "password1234" })).error).toContain("too easy");
    expect((await signUp({ code: c, email: "nonsense" })).error).toContain("valid email");
    expect([await count("users"), await count("client")]).toEqual([users, clubs]);
    expect(await signUp({ code: c, email: "second@example.com" })).toBe("/home");
  });

  it("lets only one of two people use the same code", async () => {
    const c = await code(), users = await count("users");
    const results = await Promise.all(["race1@example.com", "race2@example.com"].map((email) => signUp({ code: c, email })));
    expect(results.filter((r) => r === "/home")).toHaveLength(1);
    expect(results.find((r) => r !== "/home").error).toContain("isn't valid");
    expect(await count("users")).toBe(users + 1);
  });

  it("gives someone already signed in a club, and keeps their other team", async () => {
    web.headers = { host: "localhost:3000" };
    await run(account.signInAsSample(form({ email: "coach@demo.test" })));
    const me = (await getUser())!;
    expect(await run(account.signUp({}, form({ code: await code() })))).toBe("/home");
    expect(await q("select 1 from client_owner where user_id = $1", [me.id])).toHaveLength(1);
    expect((await loadAccess(me, team))!.roles).toEqual(["coach"]);
    // They now start on Client Home, so their other team must be listed there.
    expect(renderToStaticMarkup(await HomePage({ searchParams: Promise.resolve({}) }))).toContain(`href="/t/${team}"`);
    const spare = await code();
    expect(await run(account.signUp({}, form({ code: spare })))).toBe("/home");
    expect(await q("select 1 from client_owner where user_id = $1", [me.id])).toHaveLength(1);
  });
});

describe("signing in", () => {
  it("gives the same answer for an unknown address, no password and a wrong password", async () => {
    await signUp({ code: await code(), email: "sam@example.com" });
    newDevice();
    const answers = [await signIn("nobody@example.com", GOOD), await signIn("parent@demo.test", GOOD), await signIn("parent@demo.test", ""), await signIn("sam@example.com", OTHER)];
    for (const a of answers) expect(a.error).toBe("Email or password is wrong.");
    expect(await getUser()).toBeNull();
    expect(await signIn(" SAM@example.com ", GOOD, "/settings")).toBe("/settings");
    expect((await getUser())!.email).toBe("sam@example.com");
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test"]) expect(await signIn("sam@example.com", GOOD, bad)).toBe("/");
  });

  it("stops after 10 wrong tries, even with the right password, for 15 minutes", async () => {
    for (let i = 0; i < 10; i++) expect((await signIn("sam@example.com", OTHER)).error).toContain("wrong");
    expect((await signIn("sam@example.com", GOOD)).error).toContain("Too many tries");
    expect((await signIn("sam@example.com", GOOD)).error).toContain("Too many tries");
    await q("update auth_attempt set at = at - interval '15 minutes'");
    expect(await signIn("sam@example.com", GOOD)).toBe("/");
  });

  it("isn't fooled by many tries at once, and limits a network across addresses", async () => {
    const many = await Promise.all(Array.from({ length: 14 }, () => signIn("sam@example.com", OTHER)));
    expect(many.filter((r) => r.error.includes("wrong")).length).toBeLessThanOrEqual(10);
    await q("delete from auth_attempt");
    await q("insert into auth_attempt (kind, key) select 'sign_in_ip', 'local' from generate_series(1, 30)");
    expect((await signIn("sam@example.com", GOOD)).error).toContain("Too many tries");
  });

  it("limits guesses at sign-up codes", async () => {
    for (let i = 0; i < 10; i++) expect((await signUp({ code: `WRONG${i}`, email: "a@example.com" })).error).toContain("isn't valid");
    expect((await signUp({ code: await code(), email: "a@example.com" })).error).toContain("Too many tries");
  });

  it("trusts the network address header only on Vercel", async () => {
    web.headers["x-forwarded-for"] = "203.0.113.9";
    expect(await networkAddress()).toBe("local");
    vi.stubEnv("VERCEL", "1");
    expect(await networkAddress()).toBe("203.0.113.9");
  });

  it("offers sample people only on this computer with the local database", async () => {
    const pick = async () => { newDevice(); await run(account.signInAsSample(form({ email: "owner@demo.test" }))); return !!(await getUser()); };
    expect(await pick()).toBe(false);
    web.headers = { host: "localhost:3000" };
    expect(await pick()).toBe(true);
    vi.stubEnv("DATABASE_URL", "postgres://example.test/db");
    expect(await pick()).toBe(false);
  });
});

describe("sessions and changing a password", () => {
  it("ends this device on sign-out, and an expired or made-up session is refused", async () => {
    await signIn("sam@example.com", GOOD);
    const copy = new Map(web.jar);
    expect(await run(account.signOut())).toBe("/sign-in");
    web.jar = copy;
    expect(await getUser()).toBeNull();
    web.jar.set("st_session", "made-up");
    expect(await getUser()).toBeNull();
    await signIn("sam@example.com", GOOD);
    await q("update session set expires_at = now() where user_id = $1", [await userId("sam@example.com")]);
    expect(await getUser()).toBeNull();
  });

  it("signs out other devices when the password changes, but not this one", async () => {
    const phone = newDevice();
    await signIn("sam@example.com", GOOD);
    const laptop = newDevice();
    await signIn("sam@example.com", GOOD);
    const change = (current: string, password: string) => run(account.changePassword({}, form({ current, password })));
    expect((await change(OTHER, OTHER)).error).toContain("current password is wrong");
    expect((await change(GOOD, "short")).error).toContain("12 characters");
    expect((await change(GOOD, OTHER)).message).toContain("Password changed");
    expect(await getUser()).not.toBeNull();
    web.jar = phone;
    expect(await getUser()).toBeNull();
    expect((await signIn("sam@example.com", GOOD)).error).toContain("wrong");
    expect(await signIn("sam@example.com", OTHER)).toBe("/");
    expect(laptop.size).toBe(1);
  });

  it("lets a password link set a first password once, and only for 24 hours", async () => {
    const choose = (token: any, password = GOOD) => run(account.choosePassword(token, {}, form({ password })));
    expect(await tools.newPasswordLink(await db(), "nobody@example.com")).toBeNull();
    const old = await tools.newPasswordLink(await db(), "admin@demo.test");
    const link = await tools.newPasswordLink(await db(), " Admin@demo.test ");
    expect((await choose(old)).error).toContain("expired or was already used");
    expect((await choose(link, "short")).error).toContain("12 characters");
    expect(await choose(link)).toBe("/");
    expect((await getUser())!.email).toBe("admin@demo.test");
    expect((await choose(link, OTHER)).error).toContain("already used");

    const device = web.jar;
    const late = await tools.newPasswordLink(await db(), "admin@demo.test");
    await q("update password_link set expires_at = now()");
    expect((await choose(late)).error).toContain("expired");
    const reset = await tools.newPasswordLink(await db(), "admin@demo.test");
    newDevice();
    expect(await choose(reset, OTHER)).toBe("/");
    web.jar = device;
    expect(await getUser()).toBeNull();
  });

  it("doesn't send the password hash to the browser", async () => {
    await signIn("sam@example.com", OTHER);
    expect(Object.keys((await getUser())!).some((k) => /hash|password/.test(k))).toBe(false);
    expect(renderToStaticMarkup(await SettingsPage({ searchParams: Promise.resolve({}) }))).not.toContain("scrypt$");
  });
});

describe("joining with a new account", () => {
  const join = (token: string, values: Record<string, string>) =>
    run(account.joinWithNewAccount(token, {}, form({ name: "Robin Hale", password: GOOD, ...values })));

  it("creates an account from an invite, for the invited address only, once", async () => {
    const { token } = await newInvite(team, "robin@example.com", ["coach"]);
    expect((await join(token, { password: "short" })).error).toContain("12 characters");
    expect(await join(token, { email: "someoneelse@example.com" })).toBe(`/t/${team}`);
    const me = (await getUser())!;
    expect(me.email).toBe("robin@example.com");
    expect((await loadAccess(me, team))!.roles).toEqual(["coach"]);
    expect(await userId("someoneelse@example.com")).toBeUndefined();
    newDevice();
    expect((await join(token, {})).error).toContain("no longer valid");
  });

  it("never changes an account that already exists, even one without a password", async () => {
    const { token } = await newInvite(team, "player@demo.test", ["admin"]);
    expect((await join(token, {})).error).toContain("already has an account");
    expect(await getUser()).toBeNull();
    expect(await one("select 1 from user_password where user_id = $1", [await userId("player@demo.test")])).toBeUndefined();
    expect((await one("select used_at from invite where email = 'player@demo.test'"))!.used_at).toBeNull();
  });

  it("holds people from a join link until approved, and doesn't make them an owner", async () => {
    const link = (await one("select join_code from team where id = $1", [team]))!.join_code;
    for (const role of ["admin", "owner", "coach", ""])
      expect((await join(link, { email: "kit@example.com", role })).error).toContain("Choose whether");
    expect((await join(link, { email: "owner@demo.test", role: "parent" })).error).toContain("Sign in instead");
    expect(await join(link, { email: "kit@example.com", role: "parent", player_name: "Ali" })).toBe(`/join/${link}?sent=1`);
    const me = (await getUser())!;
    expect(await loadAccess(me, team)).toBeNull();
    expect((await one("select status from membership where user_id = $1", [me.id]))!.status).toBe("pending");
    await q("update membership set status = 'removed' where user_id = $1", [me.id]);
    const values = { name: "Sneaky", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" };
    expect(await run(teams.createTeam(form(values)))).toContain("Only an Owner");
    expect(await teams.createTeamFromSheet(form(values), [], [])).toEqual({ error: "Only an Owner can create a team." });
    expect(await q("select 1 from client_owner where user_id = $1", [me.id])).toHaveLength(0);
  });

  it("limits new accounts from join links", async () => {
    const link = (await one("select join_code from team where id = $1", [team]))!.join_code;
    await q("insert into auth_attempt (kind, key) select 'join_ip', 'local' from generate_series(1, 10)");
    expect((await join(link, { email: "late@example.com", role: "parent" })).error).toContain("Too many tries");
    expect(await userId("late@example.com")).toBeUndefined();
  });
});
