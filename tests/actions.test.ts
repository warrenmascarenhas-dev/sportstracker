// Runs the form actions against a real in-memory database. Only Next.js itself is stubbed.
import { randomUUID } from "node:crypto";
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
import { GET as getStream } from "@/app/api/games/[game]/stream/route";
import { GET as getLogo } from "@/app/api/teams/[team]/logo/route";
import * as teams from "@/features/teams/actions";
import { emailColumns, emailsIn, matchColumns, playersIn, rowProblem } from "@/features/roster/sheet";
import * as roster from "@/features/roster/actions";
import * as schedule from "@/features/schedule/actions";
import * as games from "@/features/games/actions";
import { arrangeForwards } from "@/features/games/forwards";
import { publish } from "@/features/games/live";
import { gameRosterRows, rosterRows } from "@/features/roster/server";
import { applyOps, loadEvents, loadGame } from "@/features/games/server";
import { seasonTotals } from "@/features/stats";
import { menuTeam, openTeams } from "@/features/teams/server";
import { loadAccess } from "@/lib/context";

const form = (values: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
/** Runs an action and returns where it redirected, or "" if it simply finished. */
const run = async (p: Promise<unknown>) => {
  try { await p; return ""; } catch (e: any) { if (e.url === undefined) throw e; return decodeURIComponent(e.url); }
};
const become = async (email: string) => {
  state.user = (await one("select * from users where email = $1", [email]))
    ?? (await one("insert into users (email, display_name) values ($1,$1) returning *", [email]));
};

let team: string;
beforeAll(async () => {
  await seed(await getDb());
  team = (await one("select id from team"))!.id;
});

describe("parents and players limited to their own stats", () => {
  it("hides teammates' stats from them and nobody else", async () => {
    const context = async (email: string) => {
      await become(email);
      return (await loadAccess(state.user, team))!;
    };
    await become("admin@demo.test");
    await run(teams.saveVisibility(team, form({ scope: "own", goals: "on", number: "on" })));

    const parent = await context("parent@demo.test");
    expect(parent.ownStatsOnly).toBe(true);
    const rows = await rosterRows(parent);
    const mine = rows.filter((r) => parent.playerIds.includes(r.id)), others = rows.filter((r) => !parent.playerIds.includes(r.id));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((r) => !r.hidden && (r.goalie ? "shotsAgainst" in r.values : "goals" in r.values))).toBe(true);
    expect(others.every((r) => r.hidden && Object.keys(r.values).every((k) => ["number", "position", "shoots"].includes(k)))).toBe(true);

    for (const email of ["coach@demo.test", "volunteer@demo.test", "owner@demo.test"])
      expect((await rosterRows(await context(email))).some((r) => r.hidden)).toBe(false);

    await become("admin@demo.test");
    await run(teams.saveVisibility(team, form({ scope: "team", goals: "on", number: "on" })));
    expect((await context("parent@demo.test")).ownStatsOnly).toBe(false);
  });
});

describe("switching between teams", () => {
  it("lists only teams the person can open", async () => {
    await become("parent@demo.test");
    const names = async () => (await openTeams(state.user.id)).map((t) => t.name);
    const mine = (await names())[0];
    expect(await names()).toEqual([mine]);
    expect((await menuTeam(state.user))!.team.id).toBe(team);

    const client = (await one<any>("insert into client (name) values ('Other club') returning id"))!.id;
    const add = async (name: string, status: string | null, archived = false) => {
      const id = (await one<any>("insert into team (client_id, name, sport, time_zone, archived_at) values ($1,$2,'hockey','America/Toronto',$3) returning id", [client, name, archived ? new Date() : null]))!.id;
      if (status) await q("insert into membership (team_id, user_id, roles, status) values ($1,$2,'{coach}',$3)", [id, state.user.id, status]);
      return id;
    };
    await add("Aces", "active");
    await add("Waiting", "pending");
    await add("Left", "removed");
    await add("Archived", "active", true);
    const stranger = await add("Strangers", null);
    expect(await names()).toEqual(["Aces", mine]);
    expect(await menuTeam(state.user, stranger)).toBeNull();

    await q("insert into client_owner values ($1,$2)", [client, state.user.id]);
    expect(await names()).toEqual(["Aces", "Left", mine, "Strangers", "Waiting"]);

    await q("delete from client_owner where client_id = $1", [client]);
    await q("delete from membership where team_id in (select id from team where client_id = $1)", [client]);
    await q("delete from team where client_id = $1", [client]);
    await q("delete from client where id = $1", [client]);
  });
});

describe("Save all changes in settings", () => {
  it("saves every section together, or nothing if one is wrong", async () => {
    const member = async (email: string) => (await one<any>(
      "select m.id, m.roles, m.status from membership m join users u on u.id = m.user_id where u.email = $1 and m.team_id = $2", [email, team]));
    const teamName = async () => (await one<any>("select name from team where id = $1", [team])).name;
    const before = await teamName(), parent = await member("parent@demo.test");
    const changes = (roles: [string, string][]) => [
      { kind: "team" as const, entries: [["name", "Renamed Team"], ["time_zone", "America/Toronto"]] as [string, string][] },
      { kind: "visibility" as const, entries: [["scope", "own"], ["goals", "on"]] as [string, string][] },
      { kind: "member" as const, id: parent.id, entries: roles },
    ];
    await become("admin@demo.test");
    expect((await teams.saveAll(team, changes([]))).error).toMatch(/at least one role\. Nothing was saved\./);
    expect(await teamName()).toBe(before);

    expect(await teams.saveAll(team, changes([["role", "parent"], ["role", "contributor"]]))).toEqual({});
    expect(await teamName()).toBe("Renamed Team");
    expect((await member("parent@demo.test")).roles).toEqual(["parent", "contributor"]);
    expect((await one<any>("select own_stats_only from team where id = $1", [team])).own_stats_only).toBe(true);

    await q("update membership set status = 'pending' where id = $1", [parent.id]);
    expect((await teams.saveAll(team, changes([["role", "parent"]]))).error).toBeDefined();
    expect((await member("parent@demo.test")).status).toBe("pending");

    await become("coach@demo.test");
    expect(await run(teams.saveAll(team, changes([["role", "admin"]])))).toContain("permission");

    await q("update membership set status = 'active', roles = $2 where id = $1", [parent.id, parent.roles]);
    await q("update team set name = $2, own_stats_only = false where id = $1", [team, before]);
    await q("delete from stat_visibility where team_id = $1", [team]);
  });
});

describe("teams and invites", () => {
  it("lets an Owner create a team, but not an Admin", async () => {
    const values = { name: "Juniors", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" };
    await become("admin@demo.test");
    expect(await run(teams.createTeam(form(values)))).toContain("Only an Owner");
    await become("owner@demo.test");
    expect(await run(teams.createTeam(form(values)))).toContain("/settings?message=Team created");
  });

  it("works from invite to membership, once", async () => {
    await become("admin@demo.test");
    const url = await run(teams.createInvites(team, form({ emails: "new@demo.test, not-an-email", role: "coach" })));
    const token = url.match(/new@demo\.test\|([\w-]+)/)![1];
    await become("someoneelse@demo.test");
    expect(await run(teams.acceptInvite(token))).toContain("isn't valid");
    await become("new@demo.test");
    expect(await run(teams.acceptInvite(token))).toBe(`/t/${team}`);
    expect(await run(teams.acceptInvite(token))).toContain("isn't valid");
  });

  it("lets managers add a team logo that only members can open", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const upload = (data: Uint8Array | string) => {
      const f = new FormData();
      f.set("logo", new File([data as BlobPart], "logo.png", { type: "image/png" }));
      return teams.saveLogo(team, f);
    };
    const open = () => getLogo(new Request("http://localhost/"), { params: Promise.resolve({ team }) });
    const version = async () => (await loadAccess(state.user, team))!.team.logo;

    await become("coach@demo.test");
    expect(await run(upload(png))).toContain("don't have permission");
    await become("admin@demo.test");
    expect(await upload("<svg onload='alert(1)'/>")).toContain("PNG, JPG or WebP");
    expect(await version()).toBeNull();
    expect(await upload(png)).toBeUndefined();
    const first = await version();
    await upload(png);
    expect(await version()).not.toBe(first);

    await become("parent@demo.test");
    const res = await open();
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
    await become("outsider@demo.test");
    expect((await open()).status).toBe(404);

    await become("admin@demo.test");
    await teams.removeLogo(team);
    expect((await open()).status).toBe(404);
  });

  it("creates a team from a spreadsheet and links each invited person to their players", async () => {
    const team = { name: "Sheet Team", time_zone: "America/Toronto", season: "26-27", starts_on: "2026-08-01", ends_on: "2027-05-31", sport: "hockey" };
    const table = [
      ["First name", "Last name", "Number", "Position", "Parent Email", "Player Email"],
      ["Ann", "Lee", "4", "D", "Mum@demo.test; dad@demo.test", ""],
      ["Ben", "Lee", "9", "Center", "mum@demo.test", "ben@demo.test"],
      ["Cat", "Ray", "9", "LW", "cat@demo.test", ""],
      ["Dee", "Fox", "", "", "dee@demo.test", ""],
    ];
    expect(emailColumns(table[0]).map((c) => c.role)).toEqual(["parent", "player"]);
    const all = playersIn(table, matchColumns(table[0]));
    expect(all.map((p) => rowProblem(p, all))).toEqual(["", "Duplicate number", "Duplicate number", "Missing position"]);

    table[3][2] = "11";
    const rows = playersIn(table, matchColumns(table[0])).slice(0, 3);
    const links = rows.flatMap((_, player) => emailColumns(table[0]).flatMap((c) => emailsIn(table[player + 1][c.column]).map((email) => ({ email, role: c.role, player }))));

    await become("admin@demo.test");
    expect(await teams.createTeamFromSheet(form(team), rows, links)).toEqual({ error: "Only an Owner can create a team." });
    await become("owner@demo.test");
    const made = await teams.createTeamFromSheet(form(team), rows, links);
    if ("error" in made) throw new Error(made.error);
    expect(made).toMatchObject({ saved: 3, errors: [] });
    expect(made.invites.map((i) => i.email).sort()).toEqual(["ben@demo.test", "cat@demo.test", "dad@demo.test", "mum@demo.test"]);

    const mum = made.invites.find((i) => i.email === "mum@demo.test")!;
    expect(mum.players).toEqual(["Ann Lee", "Ben Lee"]);
    await become("mum@demo.test");
    expect(await run(teams.acceptInvite(mum.token))).toBe(`/t/${made.id}`);
    expect((await loadAccess(state.user, made.id))!.playerIds).toHaveLength(2);
    await become("ben@demo.test");
    await run(teams.acceptInvite(made.invites.find((i) => i.email === "ben@demo.test")!.token));
    expect(await q("select relationship from membership_player mp join membership m on m.id = mp.membership_id where m.user_id = $1", [state.user.id]))
      .toEqual([{ relationship: "self" }]);
    await q("update team set archived_at = now() where id = $1", [made.id]);
  });

  it("holds code users until approved", async () => {
    const code = (await one("select join_code from team where id = $1", [team]))!.join_code;
    await become("waiting@demo.test");
    expect(await run(teams.requestJoin(code, form({ role: "parent", player_name: "Sam" })))).toContain("sent=1");
    const m = (await one("select id, status from membership where user_id = $1", [state.user.id]))!;
    expect(m.status).toBe("pending");
    await become("admin@demo.test");
    const player = (await one("select id from player where team_id = $1 limit 1", [team]))!.id;
    await run(teams.saveMember(team, m.id, form({ intent: "save", role: "parent", player_id: player })));
    expect((await one("select status from membership where id = $1", [m.id]))!.status).toBe("active");
    await run(teams.saveMember(team, m.id, form({ intent: "remove" })));
    expect((await one("select status from membership where id = $1", [m.id]))!.status).toBe("removed");
  });
});

describe("roster, schedule and attendance", () => {
  it("adds and imports players, refusing a taken number", async () => {
    await become("owner@demo.test");
    expect(await run(roster.addPlayer(team, form({ first_name: "New", last_name: "Kid", jersey_number: "9", position: "C", shoots: "" })))).toContain("already taken");
    const r = await roster.importPlayers(team, [{ first_name: "New", last_name: "Kid", jersey_number: 55, position: "D", shoots: "L" }]);
    expect(r).toEqual({ saved: 1, stats: 0, errors: [] });
  });

  it("creates a game event, then lets a parent answer only for their child", async () => {
    await become("owner@demo.test");
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const url = await run(schedule.saveEvent(team, null, form({ type: "game", date: tomorrow, start: "18:00", end: "19:30", opponent: "Owls", home_away: "away" })));
    const eventId = url.match(/events\/([\w-]+)/)![1];
    expect((await one("select title from event where id = $1", [eventId]))!.title).toBe("@ Owls");
    expect(await run(schedule.saveEvent(team, eventId, form({ type: "game", date: tomorrow, start: "18:30", end: "20:00", opponent: "Owls" })))).toContain("Saved");

    await become("parent@demo.test");
    const [own, other] = await Promise.all(["Carter", "Stone"].map(async (n) => (await one("select id from player where last_name = $1 and team_id = $2", [n, team]))!.id));
    expect(await run(schedule.answer(team, eventId, own, form({ answer: "yes", note: "Arriving late" })))).toBe("");
    expect(await run(schedule.answer(team, eventId, other, form({ answer: "no" })))).toContain("only answer for your own");
  });

  it("lets a manager correct attendance after an event", async () => {
    await become("admin@demo.test");
    const e = (await one("select id from event where team_id = $1 and type = 'practice' and starts_at < now() limit 1", [team]))!.id;
    const p = (await one("select id from player where team_id = $1 and last_name = 'Stone'", [team]))!.id;
    await schedule.correctAttendance(team, e, p, "absent");
    expect((await one("select actual from attendance where event_id = $1 and player_id = $2", [e, p]))!.actual).toBe("absent");
  });
});

describe("running a game", () => {
  it("ends a live connection before the host's five-minute limit", async () => {
    await become("coach@demo.test");
    const game = (await one("select id from game where team_id = $1 limit 1", [team]))!.id;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    try {
      const res = await getStream(new Request("http://localhost/"), { params: Promise.resolve({ game }) });
      let ended = false;
      const text = res.text().then((t) => { ended = true; return t; });
      await vi.advanceTimersByTimeAsync(240_000);
      expect(ended).toBe(false);
      publish(game);
      await vi.advanceTimersByTimeAsync(40_000);
      expect(ended).toBe(true);
      expect(await text).toContain("data: changed");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps each forward under LW, C or RW", () => {
    const position: Record<string, string> = { c: "C", l: "LW", r: "RW", d: "D", c2: "C" };
    const arrange = (line: string[]) => arrangeForwards(line, (id) => position[id]);
    expect(arrange(["c", "l", "r"])).toEqual(["l", "c", "r"]);
    expect(arrange(["c", "r"])).toEqual(["", "c", "r"]);
    expect(arrange(["c", "c2", "d"])).toEqual(["c2", "c", "d"]);
  });

  it("cancels a start made by accident, until something is recorded", async () => {
    await become("owner@demo.test");
    const today = new Date().toISOString().slice(0, 10);
    const day = { date: today, start: "00:30", end: "01:30" };
    const event = (await run(schedule.saveEvent(team, null, form({ type: "game", ...day, opponent: "Herons" })))).match(/events\/([\w-]+)/)![1];
    const game = (await one("select id from game where event_id = $1", [event]))!.id;
    // Already on game day whatever the clock says in the team's time zone.
    await q("update event set starts_at = now(), ends_at = now() + interval '1 hour' where id = $1", [event]);
    const players = await q("select p.id, r.position from roster_entry r join player p on p.id = r.player_id where p.team_id = $1", [team]);
    const goalie = players.find((p) => p.position === "G")!.id;
    const start = () => run(games.saveSetup(team, game, form({ dressed: players.map((p) => p.id), goalie, intent: "start" })));
    const stage = async () => (await one("select stage from game where id = $1", [game]))!.stage;
    const path = `/t/${team}/games/${game}`;

    expect(await run(games.cancelStart(team, game))).toContain("isn't live");
    expect(await start()).toBe(path);

    // A coach can start a game but not cancel the start.
    await become("coach@demo.test");
    await run(games.cancelStart(team, game)).catch(() => {});
    expect(await stage()).toBe("live");

    await become("admin@demo.test");
    const ctx = (await loadAccess(state.user, team))!;
    const shot = { op: "add", event: { id: randomUUID(), type: "shot", side: "us", strength: null, players: [], details: {}, occurredAt: Date.now(), recordedBy: "" } };
    expect((await applyOps(ctx, game, [shot]))[0].status).toBe("ok");
    expect(await run(games.cancelStart(team, game))).toContain("Undo it first");
    expect(await stage()).toBe("live");

    await applyOps(ctx, game, [{ op: "void", id: shot.event.id }]);
    expect(await run(games.cancelStart(team, game))).toContain("Start cancelled");
    expect(await stage()).toBe("scheduled");
    expect(await loadEvents(game)).toEqual([]);
    expect((await loadGame(game, team))!.lineup!.dressed.length).toBe(players.length);
    expect((await applyOps(ctx, game, [{ ...shot, event: { ...shot.event, id: randomUUID() } }]))[0].status).toBe("rejected");

    // It can be started again cleanly, and cancelled again.
    await start();
    expect((await loadEvents(game)).map((e) => e.type).sort()).toEqual(["goalie_change", "period_start"]);
    await run(games.cancelStart(team, game));

    // The event can still be changed to something other than a game.
    expect(await run(schedule.saveEvent(team, event, form({ type: "practice", title: "Practice", ...day })))).toContain("Saved");
    expect(await one("select 1 from game where id = $1", [game])).toBeUndefined();
  });

  it("goes from lineup to locked and updates season totals", async () => {
    await become("coach@demo.test");
    const game = (await one("select g.id from game g join event e on e.id = g.event_id where g.stage = 'scheduled' and g.team_id = $1 order by e.starts_at limit 1", [team]))!.id;
    const players = await q("select p.id, r.position from roster_entry r join player p on p.id = r.player_id where p.team_id = $1 order by r.jersey_number", [team]);
    const goalie = players.find((p) => p.position === "G")!.id;
    const url = await run(games.saveSetup(team, game, form({ dressed: players.map((p) => p.id), goalie, intent: "start" })));
    expect(url).toBe(`/t/${team}/games/${game}`);

    await become("admin@demo.test");
    const season = (await one("select id from season where team_id = $1", [team]))!.id;
    const before = Object.values(await seasonTotals(season)).reduce((n, t) => n + t.games, 0);
    expect(await run(games.finishGame(team, game, form({ period: "3" })))).toBe(`/t/${team}/games/${game}/notes`);
    expect(await run(games.saveSetup(team, game, form({ dressed: [] })))).toContain("lineup is locked");

    // A coach can write notes but not close the game.
    await become("coach@demo.test");
    await run(games.addNote(team, game, form({ intent: "close" })));
    expect((await one("select stage from game where id = $1", [game]))!.stage).toBe("ended");

    await become("admin@demo.test");
    expect(await run(games.addNote(team, game, form({ body: "Good game", intent: "close" })))).toBe(`/t/${team}/games/${game}`);
    expect((await one("select stage from game where id = $1", [game]))!.stage).toBe("locked");
    expect(Object.values(await seasonTotals(season)).reduce((n, t) => n + t.games, 0)).toBeGreaterThan(before);
    expect((await one("select body from game_note where game_id = $1", [game]))!.body).toBe("Good game");
  });

  it("shows one game's stats on their own, leaving out hidden stats", async () => {
    const game = (await one("select g.id from game g join event e on e.id = g.event_id where g.stage = 'locked' and g.team_id = $1 order by e.starts_at limit 1", [team]))!.id;
    const stored = await q("select player_id, stats from player_game_stats where game_id = $1", [game]);
    const view = async (email: string) => {
      await become(email);
      return gameRosterRows((await loadAccess(state.user, team))!, (await loadGame(game, team))!);
    };

    const rows = await view("admin@demo.test");
    expect(rows.map((r) => r.id).sort()).toEqual(stored.map((s) => s.player_id).sort());
    for (const r of rows.filter((x) => !x.goalie)) {
      expect(r.values.goals).toBe(stored.find((s) => s.player_id === r.id)!.stats.goals);
      expect(r.values.attendancePct).toBeUndefined();
    }
    const won = stored.reduce((n, s) => n + Number(s.stats.fow ?? 0), 0);
    expect(rows.reduce((n, r) => n + (r.faceoffs?.won ?? 0), 0)).toBe(won);
    expect(won).toBeGreaterThan(0);
    const season = await rosterRows((await loadAccess(state.user, team))!);
    const goals = (list: typeof rows) => list.reduce((n, r) => n + Number(r.values.goals ?? 0), 0);
    expect(goals(rows)).toBeLessThan(goals(season));

    for (const r of await view("parent@demo.test")) {
      expect(r.values.plusMinus).toBeUndefined();
      expect(r.faceoffs).toBeUndefined();
    }
  });
});
