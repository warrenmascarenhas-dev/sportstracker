// Made-up sample data for local testing. Runs once, when the database is empty.
import { randomBytes, randomUUID } from "node:crypto";
import { hashCode } from "@/features/account/server";
import type { Db } from "@/lib/db";
import { gameStatRows, type GameEvent, type Lineup } from "@/sports/hockey/stats";

const PLAYERS: [string, string, number, string, "L" | "R"][] = [
  ["Avery", "Stone", 1, "G", "L"], ["Jordan", "Blake", 31, "G", "L"],
  ["Riley", "Carter", 9, "C", "L"], ["Morgan", "Reyes", 11, "LW", "L"], ["Casey", "Nguyen", 14, "RW", "R"],
  ["Sam", "Patel", 17, "C", "R"], ["Quinn", "Walsh", 19, "LW", "L"], ["Drew", "Okafor", 21, "RW", "R"],
  ["Jamie", "Fortin", 23, "C", "L"], ["Rowan", "Silva", 27, "LW", "L"], ["Harper", "Kim", 29, "RW", "R"],
  ["Emerson", "Roy", 2, "D", "L"], ["Finley", "Brooks", 4, "D", "R"], ["Parker", "Singh", 5, "D", "L"],
  ["Reese", "Martin", 6, "D", "R"], ["Skyler", "Dubois", 7, "D", "L"], ["Taylor", "Ahmed", 8, "D", "R"],
];

export async function seed(db: Db) {
  const one = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p as any[])).rows[0];
  if (await one("select 1 from users limit 1")) return;
  const id = async (sql: string, p: unknown[]) => (await one<{ id: string }>(`${sql} returning id`, p)).id;
  const user = (email: string, name: string) => id("insert into users (email, display_name) values ($1,$2)", [email, name]);

  const owner = await user("owner@demo.test", "Olivia Owner");
  const admin = await user("admin@demo.test", "Adam Admin");
  const coach = await user("coach@demo.test", "Casey Coach");
  const volunteer = await user("volunteer@demo.test", "Val Volunteer");
  const parent = await user("parent@demo.test", "Pat Parent");
  const player = await user("player@demo.test", "Sam Patel");

  // For trying the sign-up page. Real codes come from npm run signup:code.
  await db.query("insert into signup_code (code_hash, note, expires_at) values ($1, 'Sample code', now() + interval '10 years')", [hashCode("TEST-TEST-TEST-TEST")]);

  const client = await id("insert into client (name) values ($1)", ["Demo Hockey Club"]);
  await db.query("insert into client_owner values ($1,$2)", [client, owner]);
  const team = await id("insert into team (client_id, name, time_zone, join_code) values ($1,$2,$3,$4)",
    [client, "Ridgeview Rockets", "America/Toronto", randomBytes(5).toString("hex")]);
  const now = Date.now();
  const day = 86_400_000;
  const season = await id("insert into season (team_id, name, starts_on, ends_on) values ($1,$2,$3,$4)",
    [team, "2026–27", new Date(now - 200 * day), new Date(now + 200 * day)]);

  const ids: string[] = [];
  for (const [first, last, number, position, shoots] of PLAYERS) {
    const pid = await id("insert into player (team_id, first_name, last_name, shoots) values ($1,$2,$3,$4)", [team, first, last, shoots]);
    ids.push(pid);
    await db.query("insert into roster_entry (season_id, player_id, jersey_number, position, active_from) values ($1,$2,$3,$4,$5)",
      [season, pid, number, position, new Date(now - 200 * day)]);
  }

  const member = async (u: string, roles: string[]) =>
    id("insert into membership (team_id, user_id, roles, status) values ($1,$2,$3,'active')", [team, u, roles]);
  await member(admin, ["admin"]);
  await member(coach, ["coach"]);
  await member(volunteer, ["contributor"]);
  const pm = await member(parent, ["parent"]);
  const sm = await member(player, ["player"]);
  await db.query("insert into membership_player values ($1,$2,'parent')", [pm, ids[2]]);
  await db.query("insert into membership_player values ($1,$2,'self')", [sm, ids[5]]);

  const goalies = new Set(ids.slice(0, 2));
  const forwards = ids.slice(2, 11);
  const defense = ids.slice(11);
  const lineup: Lineup = {
    dressed: ids,
    lines: [0, 3, 6].map((i) => forwards.slice(i, i + 3)),
    pairs: [0, 2, 4].map((i) => defense.slice(i, i + 2)),
  };

  const event = async (type: string, title: string, start: number, mins: number, location: string) =>
    id("insert into event (team_id, season_id, type, title, starts_at, ends_at, location) values ($1,$2,$3,$4,$5,$6,$7)",
      [team, season, type, title, new Date(start), new Date(start + mins * 60_000), location]);
  const hawks = await id("insert into opponent (team_id, name) values ($1,$2)", [team, "Lakeside Hawks"]);
  const bears = await id("insert into opponent (team_id, name) values ($1,$2)", [team, "North Bay Bears"]);
  const game = async (opponent: string, name: string, start: number, homeAway: string) => {
    const ev = await event("game", `${homeAway === "home" ? "vs" : "@"} ${name}`, start, 90,
      homeAway === "home" ? "Ridgeview Arena" : "Visitor Ice Centre");
    return id("insert into game (event_id, team_id, opponent_id, home_away) values ($1,$2,$3,$4)", [ev, team, opponent, homeAway]);
  };

  // Three finished games.
  let n = 3;
  const rand = (max: number) => (n = (n * 73 + 41) % 1009) % max;
  const past: [string, string, number, string, number, number][] = [
    [hawks, "Lakeside Hawks", 21, "home", 4, 2], [bears, "North Bay Bears", 14, "away", 1, 3], [hawks, "Lakeside Hawks", 7, "away", 3, 3],
  ];
  for (const [opp, name, daysAgo, homeAway, us, them] of past) {
    const start = now - daysAgo * day;
    const gid = await game(opp, name, start, homeAway);
    const events: GameEvent[] = [];
    const add = (type: GameEvent["type"], at: number, extra: Partial<GameEvent> = {}) =>
      events.push({ id: randomUUID(), type, side: null, strength: null, players: [], details: {}, occurredAt: at, recordedBy: admin, ...extra });
    add("goalie_change", start, { details: { goalieId: ids[0] } });
    for (let p = 0; p < 3; p++) {
      const t0 = start + p * 25 * 60_000;
      add("period_start", t0 + 1);
      add("period_end", t0 + 20 * 60_000);
      for (let i = 0; i < 16; i++) add("shot", t0 + 2000 + rand(1190) * 1000, { side: i % 2 ? "them" : "us" });
      for (let i = 0; i < 5; i++)
        add("faceoff", t0 + 3000 + rand(1190) * 1000,
          { players: [{ playerId: forwards[rand(3) * 3], role: "faceoff" }], details: { outcome: rand(10) < 6 ? "win" : "loss", location: "center" } });
    }
    for (let i = 0; i < us + them; i++) {
      const side = i < us ? "us" : "them";
      const l = rand(3), d = rand(3);
      const onIce = [...lineup.lines[l], ...lineup.pairs[d]];
      const players: GameEvent["players"] = onIce.map((playerId) => ({ playerId, role: "on_ice" }));
      if (side === "us") players.push({ playerId: onIce[rand(3)], role: "scorer" }, { playerId: onIce[3 + rand(2)], role: "assist_1" });
      add("goal", start + (2 + rand(68)) * 60_000, { side, strength: "full", players });
    }
    for (const e of events)
      await db.query(
        `insert into game_event (id, game_id, team_id, type, side, strength, players, details, occurred_at, recorded_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [e.id, gid, team, e.type, e.side, e.strength, JSON.stringify(e.players), e.details, new Date(e.occurredAt), e.recordedBy]);
    await db.query("update game set stage = 'locked', lineup = $2, started_at = $3, ended_at = $3, locked_at = now(), locked_by = $4 where id = $1",
      [gid, lineup, new Date(start), owner]);
    for (const [pid, stats] of gameStatRows(events, lineup, goalies))
      await db.query("insert into player_game_stats values ($1,$2,$3)", [gid, pid, stats]);
    await db.query("insert into game_note (game_id, author_id, body) values ($1,$2,$3)",
      [gid, coach, `${name}: strong forecheck. Keep our changes short.`]);
  }

  // Attendance history, then what's coming up.
  for (const [i, daysAgo] of [18, 11, 4].entries()) {
    const ev = await event("practice", "Practice", now - daysAgo * day, 60, "Ridgeview Arena");
    for (let p = 0; p < ids.length; p++)
      await db.query("insert into attendance (event_id, player_id, answer) values ($1,$2,$3)", [ev, ids[p], (p + i) % 6 === 0 ? "no" : "yes"]);
  }
  await game(hawks, "Lakeside Hawks", now, "home");
  await event("practice", "Practice", now + 2 * day, 60, "Ridgeview Arena");
  await event("gym", "Team gym session", now + 4 * day, 60, "Community Gym");
  await game(bears, "North Bay Bears", now + 7 * day, "away");
}
