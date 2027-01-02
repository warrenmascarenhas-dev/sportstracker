// Deleting a team, against a real in-memory database. Only Next.js itself is stubbed.
import { beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ user: null as any }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw Object.assign(new Error("redirect"), { url }); },
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => state.user, getUser: async () => state.user,
  startSession: async () => {}, endSession: async () => {}, isLocalRequest: async () => true,
}));

import { getDb, one, q } from "@/lib/db";
import { seed } from "@/server/seed";
import * as teams from "@/features/teams/actions";

const TABLES = ["team", "season", "membership", "membership_player", "player", "roster_entry", "invite", "invite_player", "stat_visibility", "team_logo",
  "opponent", "calendar_source", "event", "attendance", "game", "tracker_assignment", "game_event", "game_note", "player_game_stats", "imported_stats", "change_log"];
const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await one<{ n: number }>(`select count(*)::int as n from ${t}`))!.n])));
const run = async (p: Promise<unknown>) => {
  try { await p; return ""; } catch (e: any) { if (e.url === undefined) throw e; return decodeURIComponent(e.url); }
};
const become = async (email: string) => { state.user = await one("select * from users where email = $1", [email]); };
const confirm = (name: string) => { const f = new FormData(); f.set("confirm", name); return f; };

let team: string, name: string;
beforeAll(async () => {
  await seed(await getDb());
  ({ id: team, name } = (await one<{ id: string; name: string }>("select id, name from team"))!);
  // Fill the tables the sample data leaves empty, so a wrong delete order would show up.
  const user = (await one("select id from users where email = 'owner@demo.test'"))!.id;
  const game = (await one("select id, event_id from game where stage = 'scheduled' limit 1"))!;
  const player = (await one("select id from player limit 1"))!.id;
  await q("insert into team_logo (team_id, type, data) values ($1,'image/png',$2)", [team, new Uint8Array([1])]);
  await q("insert into calendar_source (team_id, url) values ($1,'https://example.com/c.ics')", [team]);
  await q("insert into invite (team_id, email, roles, token_hash, expires_at) values ($1,'a@demo.test','{coach}','x', now())", [team]);
  await q("insert into invite_player select id, $1, 'parent' from invite where token_hash = 'x'", [player]);
  await q("insert into imported_stats (season_id, player_id, stats, imported_by) select id, $2, '{}', $3 from season where team_id = $1", [team, player, user]);
  await q("insert into stat_visibility values ($1,'plus',true)", [team]);
  await q("insert into attendance (event_id, player_id, answer) values ($1,$2,'yes') on conflict do nothing", [game.event_id, player]);
  await q("insert into tracker_assignment values ($1,'shots',$2)", [game.id, user]);
  await q("insert into game_note (game_id, author_id, body) values ($1,$2,'note')", [game.id, user]);
  await q("insert into change_log (team_id, game_id, user_id, action) values ($1,$2,$3,'test')", [team, game.id, user]);
});

describe("deleting a team", () => {
  it("is for an Owner who types the name, and removes that team's data only", async () => {
    await become("owner@demo.test");
    const other = await run(teams.createTeam(Object.entries({ name: "Juniors", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" })
      .reduce((f, [k, v]) => (f.set(k, v), f), new FormData())));
    const juniors = other.split("/")[2];
    const before = await counts();
    for (const [table, n] of Object.entries(before)) expect(n, table).toBeGreaterThan(0);

    await become("admin@demo.test");
    expect(await run(teams.deleteTeam(team, confirm(name)))).toContain("Only an Owner");
    await become("owner@demo.test");
    expect(await run(teams.deleteTeam(team, confirm("something else")))).toContain("doesn't match");
    expect(await counts()).toEqual(before);

    expect(await run(teams.deleteTeam(team, confirm(name)))).toContain(`${name} was deleted`);
    const after = await counts();
    expect(after).toMatchObject({ team: 1, season: 1, membership: 0, player: 0, event: 0, game: 0, game_event: 0, team_logo: 0 });
    expect((await one("select id from team"))!.id).toBe(juniors);
    expect((await one("select name from team_deletion"))!.name).toBe(name);
    expect((await q("select 1 from users")).length).toBeGreaterThan(5);
  });

  it("also works on an archived team", async () => {
    const juniors = (await one("select id from team"))!.id;
    await q("update team set archived_at = now() where id = $1", [juniors]);
    expect(await run(teams.deleteTeam(juniors, confirm("Juniors")))).toContain("was deleted");
    expect((await q("select 1 from team")).length).toBe(0);
  });
});
