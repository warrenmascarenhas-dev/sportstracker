// Runs against a real in-memory PostgreSQL with the sample data.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { loadAccess, type TeamContext } from "@/lib/context";
import { getDb, one, q, serverAddress } from "@/lib/db";
import { applyOps, gameState, loadEvents, loadGame, rosterPlayers } from "@/features/games/server";
import { applyImport } from "@/features/schedule/server";
import { classify, isPublicAddress, parseIcs } from "@/features/schedule/ical";
import { rosterRows } from "@/features/roster/server";
import { seed } from "@/server/seed";

let teamId: string, gameId: string, player: string;
const as: Record<string, TeamContext> = {};

beforeAll(async () => {
  await seed(await getDb());
  teamId = (await one("select id from team"))!.id;
  for (const who of ["owner", "admin", "coach", "volunteer", "parent"]) {
    const user = (await one<any>("select * from users where email = $1", [`${who}@demo.test`]))!;
    as[who] = (await loadAccess(user, teamId))!;
  }
  gameId = (await one("select g.id from game g join event e on e.id = g.event_id where g.stage = 'scheduled' order by e.starts_at limit 1"))!.id;
  player = (await rosterPlayers(as.owner.season.id)).find((p) => p.position === "C")!.id;
  await q("update game set stage = 'live' where id = $1", [gameId]);
  await q("insert into tracker_assignment values ($1,'shots',$2)", [gameId, as.volunteer.user.id]);
});

const add = (type: string, extra: object = {}) => ({
  op: "add", event: { id: randomUUID(), type, side: type === "shot" || type === "goal" ? "us" : null, strength: null, players: [], details: {}, occurredAt: Date.now(), recordedBy: "", ...extra },
});

describe("the shared database's address", () => {
  it("uses Supabase's transaction pooler and leaves other addresses alone", () => {
    const pooler = serverAddress("postgresql://app.ref:p%23w@aws-0-x.pooler.supabase.com:5432/postgres?sslmode=require");
    expect(pooler.toString()).toBe("postgresql://app.ref:p%23w@aws-0-x.pooler.supabase.com:6543/postgres");
    expect(serverAddress("postgresql://a:b@aws-0-x.pooler.supabase.com/postgres").port).toBe("6543");
    expect(serverAddress("postgresql://a:b@localhost:5432/app").port).toBe("5432");
    expect(serverAddress("postgresql://a:b@db.ref.supabase.co:5432/postgres").port).toBe("5432");
  });
});

describe("recording a game", () => {
  it("saves the same entry once however often it is sent", async () => {
    const shot = add("shot");
    for (let i = 0; i < 5; i++) expect((await applyOps(as.volunteer, gameId, [shot]))[0].status).toBe("ok");
    expect((await loadEvents(gameId)).length).toBe(1);
  });

  it("refuses a stat the contributor isn't assigned to, and anything from a parent or coach", async () => {
    expect((await applyOps(as.volunteer, gameId, [add("goal")]))[0].status).toBe("rejected");
    expect((await applyOps(as.parent, gameId, [add("shot")]))[0].status).toBe("rejected");
    expect((await applyOps(as.coach, gameId, [add("shot")]))[0].status).toBe("rejected");
  });

  it("undo removes the shot, and only your own unless you manage the team", async () => {
    const mine = add("shot");
    await applyOps(as.admin, gameId, [mine]);
    expect((await applyOps(as.volunteer, gameId, [{ op: "void", id: mine.event.id }]))[0].status).toBe("rejected");
    const before = (await loadEvents(gameId)).length;
    await applyOps(as.admin, gameId, [{ op: "void", id: mine.event.id }]);
    expect((await loadEvents(gameId)).length).toBe(before - 1);
  });

  it("rejects an edit made from an out of date copy", async () => {
    const goal = add("goal", { strength: "full" });
    await applyOps(as.admin, gameId, [goal]);
    const edit = (strength: string) => ({ op: "edit", id: goal.event.id, baseVersion: 1, players: [], strength });
    expect((await applyOps(as.admin, gameId, [edit("powerplay")]))[0].status).toBe("ok");
    expect((await applyOps(as.owner, gameId, [edit("shorthanded")]))[0].status).toBe("rejected");
  });

  it("keeps hidden details away from followers", async () => {
    const game = (await loadGame(gameId))!;
    await applyOps(as.admin, gameId, [add("goal", { strength: "full", players: [{ playerId: player, role: "on_ice" }] })]);
    const parent = await gameState(as.parent, game);
    expect(parent.level).toBe("follower");
    expect(parent.events).toEqual([]);
    expect(parent.lineup).toBeNull();
    const tracker = await gameState(as.volunteer, game);
    expect(tracker.events.flatMap((e) => e.players).some((p) => p.role === "on_ice")).toBe(false);
    expect((await gameState(as.coach, game)).events.flatMap((e) => e.players).length).toBeGreaterThan(0);
  });

  it("shows a limited parent only their own player in the live roster", async () => {
    const game = (await loadGame(gameId))!;
    const row = async (playerIds: string[]) =>
      (await gameState({ ...as.parent, ownStatsOnly: true, playerIds }, game)).roster!.find((r) => r.id === player)!;
    const someoneElses = await row([]);
    expect(someoneElses.hidden).toBe(true);
    expect(someoneElses.goals).toBeUndefined();
    expect(someoneElses.faceoffs).toBeUndefined();
    const own = await row([player]);
    expect(own.hidden).toBeUndefined();
    expect(own.goals).toBeDefined();
  });

  it("sends everyone a live roster, without the stats they can't see", async () => {
    await applyOps(as.admin, gameId, [add("faceoff", { players: [{ playerId: player, role: "faceoff" }], details: { outcome: "win", location: "dz-L" } })]);
    const game = (await loadGame(gameId))!;
    const row = async (who: string) => (await gameState(as[who], game)).roster!.find((r) => r.id === player)!;
    expect(await row("coach")).toMatchObject({ faceoffs: { won: 1, lost: 0, zones: { defensive: [1, 0] } } });
    expect((await row("coach")).plusMinus).toBeDefined();
    for (const who of ["parent", "volunteer"]) {
      expect(await row(who)).toHaveProperty("goals");
      expect(await row(who)).not.toHaveProperty("faceoffs");
      expect(await row(who)).not.toHaveProperty("plusMinus");
    }
  });

  it("counts a period once, however many trackers end it", async () => {
    const end = () => add("period_end", { details: { period: 1 } });
    await applyOps(as.admin, gameId, [end()]);
    await applyOps(as.owner, gameId, [end()]);
    expect((await loadEvents(gameId)).filter((e) => e.type === "period_end").length).toBe(1);
  });

  it("closes tracking when the game ends, but keeps entries made before it", async () => {
    await q("update game set stage = 'ended', ended_at = now() where id = $1", [gameId]);
    const earlier = { occurredAt: Date.now() - 60_000 };
    const later = () => add("shot", { occurredAt: Date.now() + 30_000 });
    expect((await applyOps(as.volunteer, gameId, [later()]))[0].status).toBe("rejected");
    expect((await applyOps(as.admin, gameId, [later()]))[0].status).toBe("rejected");
    expect((await applyOps(as.volunteer, gameId, [add("shot", earlier)]))[0].status).toBe("ok");
    expect((await applyOps(as.admin, gameId, [{ ...later(), reason: "missed one" }]))[0].status).toBe("ok");
    expect((await gameState(as.volunteer, (await loadGame(gameId))!)).can.shots).toBe(false);
    await q("update game set stage = 'live', ended_at = null where id = $1", [gameId]);
    await q("delete from change_log where game_id = $1", [gameId]);
  });

  it("holds late entries after locking unless they are a correction with a reason", async () => {
    await q("update game set stage = 'locked' where id = $1", [gameId]);
    const total = (await loadEvents(gameId)).length;
    expect((await applyOps(as.admin, gameId, [add("shot")]))[0].status).toBe("held");
    expect((await applyOps(as.volunteer, gameId, [{ ...add("shot"), reason: "late" }]))[0].status).toBe("held");
    expect((await loadEvents(gameId)).length).toBe(total);
    expect((await applyOps(as.admin, gameId, [{ ...add("shot"), reason: "missed one" }]))[0].status).toBe("ok");
    expect((await loadEvents(gameId)).length).toBe(total + 1);
    expect((await one("select count(*)::int as n from change_log where game_id = $1", [gameId]))!.n).toBe(1);
  });
});

describe("roster", () => {
  it("never sends hidden stats to a parent", async () => {
    const parent = await rosterRows(as.parent);
    expect(parent[2].values.goals).toBeDefined();
    expect(parent.every((r) => r.values.plusMinus === undefined && r.values.faceoffPct === undefined && r.values.attendancePct === undefined)).toBe(true);
    expect((await rosterRows(as.coach))[2].values.plusMinus).toBeDefined();
  });
});

describe("schedule import", () => {
  const ics = (location: string) => {
    const d = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
    return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:one\r\nSUMMARY:@ Hawks U13\r\nDTSTART:${d}T180000\r\nDTEND:${d}T193000\r\nLOCATION:${location}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
  };

  it("reads titles", () => {
    expect(classify("vs Hawks")).toMatchObject({ type: "game", opponent: "Hawks", homeAway: "home" });
    expect(classify("@ Hawks")).toMatchObject({ type: "game", homeAway: "away" });
    expect(classify("Something")).toMatchObject({ needsReview: true });
  });

  it("updates rather than duplicates, and keeps hand edits", async () => {
    const events = (loc: string) => parseIcs(ics(loc), "America/Toronto");
    expect((await applyImport(teamId, events("Rink A"))).added).toBe(1);
    expect((await applyImport(teamId, events("Rink A")))).toEqual({ added: 0, updated: 0, cancelled: 0 });
    await q("update event set location = 'My rink', edited_fields = '{location}' where external_uid = 'one'");
    await applyImport(teamId, events("Rink B"));
    expect((await one("select location from event where external_uid = 'one'"))!.location).toBe("My rink");
    expect((await applyImport(teamId, [])).cancelled).toBe(1);
  });

  it("blocks private network addresses", () => {
    for (const a of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "169.254.169.254", "::1", "::ffff:127.0.0.1"]) expect(isPublicAddress(a)).toBe(false);
    expect(isPublicAddress("93.184.216.34")).toBe(true);
  });
});
