// Invite emails, against a real in-memory database. Only Next.js, sign-in and Resend are stubbed: nothing is sent.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ user: null as any }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw Object.assign(new Error("redirect"), { url }); },
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => state.user, getUser: async () => state.user }));

import * as teams from "@/features/teams/actions";
import { inviteMessage } from "@/features/teams/inviteMail";
import { findInvite } from "@/features/teams/invites";
import { getDb, one, q } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { seed } from "@/server/seed";

const KEY = "re_test_only";
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
/** The settings page an action went back to, as its messages. */
const run = async (p: Promise<unknown>) => {
  try { await p; } catch (e: any) { if (e.url === undefined) throw e; return Object.fromEntries(new URL(e.url, "http://x").searchParams) as Record<string, string>; }
  return {};
};

/** What Resend was asked to send. `refuse` gives the status to answer with. */
let calls: any[][] = [];
let refuse: (batch: any[]) => number = () => 200;
const sentTo = () => calls.at(-1)!.map((m) => m.to[0]);
const invite = (emails: string, role = "parent") => run(teams.createInvites(team, form({ emails, role })));
const invited = (email: string) => one<{ id: string; emailed_at: Date | null }>("select * from invite where email = $1 and revoked_at is null", [email]);

let team: string;
beforeAll(async () => {
  await seed(await getDb());
  team = (await one("select id from team"))!.id;
});
beforeEach(async () => {
  calls = [];
  refuse = () => 200;
  state.user = await one("select u.* from users u join client_owner c on c.user_id = u.id");
  await q("delete from invite");
  vi.stubEnv("RESEND_API_KEY", KEY);
  vi.stubEnv("APP_URL", "https://app.test/");
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const batch = JSON.parse(String(init.body));
    calls.push(batch);
    const status = refuse(batch);
    return Response.json(status === 200 ? { data: batch.map(() => ({ id: "x" })) } : { name: "validation_error", message: `${batch[0].to[0]} is bad` }, { status });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("invite emails", () => {
  it("sends each person their own working link, and doesn't show it", async () => {
    const page = await invite("one@demo.test, two@demo.test");
    expect(page).toEqual({ message: "2 invites emailed." });
    expect(sentTo()).toEqual(["one@demo.test", "two@demo.test"]);
    const token = calls[0][0].text.match(/https:\/\/app\.test\/join\/(\S+)/)[1];
    expect(await findInvite(token)).toMatchObject({ email: "one@demo.test", roles: ["parent"] });
    expect(calls[0][1].text).not.toContain(token);
    expect((await invited("one@demo.test"))!.emailed_at).not.toBeNull();
  });

  it("shows links to copy when email isn't connected", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const page = await invite("one@demo.test");
    expect(page.invites).toMatch(/^one@demo\.test\|/);
    expect(page.message).toBeUndefined();
    expect(page.error).toBeUndefined();
    expect(calls).toHaveLength(0);
    expect((await invited("one@demo.test"))!.emailed_at).toBeNull();
  });

  it("shows the links when sending fails, and logs no address, link or key", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const status of [401, 429, 500]) {
      refuse = () => status;
      const page = await invite("one@demo.test");
      expect(page.message).toBeUndefined();
      const [, token] = page.invites.split("|");
      expect(await findInvite(token)).toBeTruthy();
      expect(JSON.stringify(log.mock.calls)).not.toMatch(new RegExp(`demo\\.test|${token}|${KEY}`));
    }
    vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
    expect((await invite("one@demo.test")).invites).toContain("one@demo.test|");
    expect((await invited("one@demo.test"))!.emailed_at).toBeNull();
  });

  it("leaves out only the address Resend refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    refuse = (batch) => (batch.some((m) => m.to[0] === "bad@demo.test") ? 422 : 200);
    const page = await invite("a@demo.test b@demo.test bad@demo.test c@demo.test d@demo.test");
    expect(page.message).toBe("4 invites emailed.");
    expect(page.invites).toMatch(/^bad@demo\.test\|[^,]+$/);
    expect(page.error).toContain("1 not emailed. Copy the link under Invite people");
  });

  it("limits how often one address is emailed, and how many a club sends", async () => {
    for (let i = 0; i < 3; i++) expect((await invite("one@demo.test")).message).toBe("1 invite emailed.");
    const fourth = await invite("one@demo.test");
    expect(fourth.message).toBeUndefined();
    expect(fourth.error).toContain("weren't emailed");
    expect(fourth.invites).toContain("one@demo.test|");

    const many = await invite(Array.from({ length: 100 }, (_, i) => `p${i}@demo.test`).join(" "));
    expect(many.message).toBe("97 invites emailed.");
    expect(many.invites.split(",")).toHaveLength(3);
    await q("update invite set emailed_at = now() - interval '25 hours'");
    expect((await invite("one@demo.test")).message).toBe("1 invite emailed.");
  });

  it("can't pass the limit by sending twice at once", async () => {
    const list = (p: string) => Array.from({ length: 70 }, (_, i) => `${p}${i}@demo.test`).join(" ");
    await Promise.all([invite(list("x")), invite(list("y"))]);
    expect(calls.flat()).toHaveLength(100);
  });

  it("sends again with a new link that replaces the old one", async () => {
    await invite("one@demo.test", "coach");
    const first = (await invited("one@demo.test"))!;
    const oldToken = calls[0][0].text.match(/join\/(\S+)/)[1];
    expect((await run(teams.resendInvite(team, first.id))).message).toBe("1 invite emailed.");
    const newToken = calls[1][0].text.match(/join\/(\S+)/)[1];
    expect(await findInvite(oldToken)).toBeUndefined();
    expect(await findInvite(newToken)).toMatchObject({ roles: ["coach"] });
    // The replaced one, another team's, and nonsense.
    for (const [t, id] of [[team, first.id], [team, "nonsense"]]) expect((await run(teams.resendInvite(t, id))).error).toContain("already used");
    expect(calls).toHaveLength(2);
  });

  it("only lets Owners and Admins send", async () => {
    await invite("one@demo.test");
    const { id } = (await invited("one@demo.test"))!;
    state.user = await one("select u.* from users u join membership m on m.user_id = u.id where m.roles = '{parent}' and m.status = 'active'");
    expect((await invite("two@demo.test")).error).toContain("permission");
    expect((await run(teams.resendInvite(team, id))).error).toContain("permission");
    state.user = await one("insert into users (email, display_name) values ('outsider@demo.test','Out') returning *");
    await expect(teams.resendInvite(team, id)).rejects.toThrow("notFound");
    expect(calls).toHaveLength(1);
  });

  it("emails the addresses in a spreadsheet without naming any player", async () => {
    const made = await teams.createTeamFromSheet(
      form({ name: "Foxes <b>", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" }),
      [{ first_name: "Zebedee", last_name: "Quill", jersey_number: 9, position: "C", shoots: "L" } as any],
      [{ email: "mum@demo.test", role: "parent", player: 0 }]);
    if ("error" in made) throw new Error(made.error);
    expect(made.invites).toMatchObject([{ email: "mum@demo.test", sent: true, token: "", players: ["Zebedee Quill"] }]);
    const body = JSON.stringify(calls);
    expect(body).not.toMatch(/Zebedee|Quill/);
    expect(calls[0][0].html).toContain("Foxes &lt;b&gt;");
    expect(calls[0][0].html).not.toContain("<b>");
  });

  it("keeps the subject on one line and names every role", () => {
    const m = inviteMessage("Fox\r\nBcc: x", { id: "1", email: "a@demo.test", roles: ["admin", "coach"], token: "t" });
    expect(m.subject).toBe("Join Fox Bcc: x on SportNexIQ");
    expect(m.text).toContain("as an admin and a coach.");
  });

  it("sends nothing for an empty list", async () => {
    expect(await sendMail([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});
