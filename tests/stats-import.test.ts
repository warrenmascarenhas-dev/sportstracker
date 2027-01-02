// Importing season stats, against a real in-memory database. Only Next.js itself and sign-in are stubbed.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
import { importStats, removeImportedStats } from "@/features/roster/actions";
import { rosterRows, statsImportInfo } from "@/features/roster/server";
import { leftOut, matchStatColumns, readStats, statProblem, type StatPlayer } from "@/features/roster/statSheet";
import { seasonTotals } from "@/features/stats";
import { loadAccess } from "@/lib/context";

const players: StatPlayer[] = [
  { id: "ava", name: "Avie Stone", number: 9, names: ["Ava Stone", "Avie Stone"] },
  { id: "ben", name: "Ben Reed", number: 30, names: ["Ben Reed"] },
  { id: "sam1", name: "Sam Lee", number: 4, names: ["Sam Lee"] },
  { id: "sam2", name: "Sam Lee", number: 5, names: ["Sam Lee"] },
];
const read = (table: string[][]) => readStats(table, matchStatColumns(table[0]), players);

describe("reading a stats file", () => {
  it("matches common column names", () => {
    const header = ["#", "Player", "GP", "G", "A", "PTS", "+/-", "FOW", "FOL", "SA", "GA", "SV%"];
    expect(matchStatColumns(header)).toEqual({
      name: 1, first_name: -1, last_name: -1, jersey_number: 0, games: 2, goals: 3, assists: 4, plusMinus: 6, plus: -1, minus: -1,
      fow: 7, fol: 8, shotsAgainst: 9, saves: -1, goalsAgainst: 10,
    });
  });

  it("finds the player by any name they go by, and never guesses", () => {
    const rows = read([["No.", "Player", "G"], ["9", "ava  stone", "1"], ["9", "Stone, Avie", "1"], ["5", "Sam Lee", "1"], ["", "Sam Lee", "1"], ["30", "Someone Else", "1"], ["#30", "", "1"], ["", "Totals", "9"]]);
    expect(rows.map((r) => r.playerId)).toEqual(["ava", "ava", "sam2", "", "", "ben", ""]);
  });

  it("reads numbers, treats empty cells as 0 and flags anything else", () => {
    const rows = read([["Player", "G", "A", "+/-"], ["Ava Stone", "3", "", "−4"], ["Ben Reed", "x", "1", "+2"], ["Sam Lee", "-1", "–", "0"]]);
    expect(rows[0].stats).toEqual({ goals: 3, assists: 0, plus: 0, minus: 0, extraPlusMinus: -4 });
    expect(rows.map((r) => statProblem(r.stats))).toEqual(["", "Not a whole number", "Not a whole number"]);
  });

  it("works out shots against from saves, and leaves out half a pair", () => {
    expect(read([["Player", "Saves", "GA"], ["Ben Reed", "18", "2"]])[0].stats).toEqual({ shotsAgainst: 20, goalsAgainst: 2 });
    expect(statProblem(read([["Player", "SA", "GA"], ["Ben Reed", "1", "2"]])[0].stats)).toContain("More goals");
    const half = [["Player", "GA", "FOW", "+"], ["Ben Reed", "2", "3", "4"]];
    expect(read(half)[0].stats).toEqual({});
    expect(leftOut(matchStatColumns(half[0]))).toHaveLength(3);
  });

  it("prefers separate plus and minus over one number", () => {
    expect(read([["Player", "+", "-", "+/-"], ["Ava Stone", "5", "2", "3"]])[0].stats).toEqual({ plus: 5, minus: 2, extraPlusMinus: 0 });
  });
});

describe("saving imported stats", () => {
  let team: string, season: string, skater: string, goalie: string;
  const become = async (email: string) => { state.user = await one("select * from users where email = $1", [email]); };
  const rowsFor = async (email: string) => {
    await become(email);
    return rosterRows((await loadAccess(state.user, team))!);
  };
  beforeAll(async () => {
    await seed(await getDb());
    team = (await one("select id from team"))!.id;
    await become("owner@demo.test");
    season = (await loadAccess(state.user, team))!.season.id;
    const find = async (where: string) => (await one(`select player_id from roster_entry where season_id = $1 and ${where} order by jersey_number limit 1`, [season]))!.player_id;
    [skater, goalie] = [await find("position = 'C'"), await find("position = 'G'")];
  });
  beforeEach(async () => {
    await q("delete from imported_stats");
    await become("owner@demo.test");
  });

  it("adds them to tracked totals, and importing again replaces instead of adding", async () => {
    const before = (await seasonTotals(season))[skater];
    const stats = { games: 10, goals: 4, assists: 6, plus: 0, minus: 0, extraPlusMinus: -3, fow: 5, fol: 5 };
    expect(await importStats(team, [{ player_id: skater, stats }])).toEqual({ done: true, message: "Saved stats for 1 player." });
    await importStats(team, [{ player_id: skater, stats }]);
    const after = (await seasonTotals(season))[skater];
    expect(after).toMatchObject({ games: before.games + 10, goals: before.goals + 4, assists: before.assists + 6, plus: before.plus, fow: before.fow + 5 });

    const row = (await rowsFor("owner@demo.test")).find((r) => r.id === skater)!;
    expect(row.values).toMatchObject({ goals: after.goals, points: after.goals + after.assists, plusMinus: before.plus - before.minus - 3 });
    expect((await one("select count(*)::int as n from change_log where action = 'stats.import'"))!.n).toBe(2);
  });

  it("keeps earlier stats the new file doesn't have", async () => {
    await importStats(team, [{ player_id: goalie, stats: { shotsAgainst: 100, goalsAgainst: 10 } }]);
    await importStats(team, [{ player_id: goalie, stats: { goals: 0, games: 7 } }]);
    expect((await one("select stats from imported_stats where player_id = $1", [goalie]))!.stats).toEqual({ shotsAgainst: 100, goalsAgainst: 10, goals: 0, games: 7 });
  });

  it("removes them without touching tracked games", async () => {
    const before = await seasonTotals(season);
    await importStats(team, [{ player_id: skater, stats: { goals: 4 } }]);
    await removeImportedStats(team);
    expect(await seasonTotals(season)).toEqual(before);
  });

  it("saves nothing if any row is wrong or isn't on this team's roster", async () => {
    const other = (await one("insert into team (client_id, name, sport, time_zone) select client_id, 'Other', sport, time_zone from team where id = $1 returning id", [team]))!.id;
    const stranger = (await one("insert into player (team_id, first_name, last_name) values ($1,'Not','Ours') returning id", [other]))!.id;
    const good = { player_id: skater, stats: { goals: 1 } };
    for (const bad of [{ player_id: stranger, stats: { goals: 1 } }, good, { player_id: goalie, stats: { goals: -1 } }, { player_id: goalie, stats: {} },
      { player_id: goalie, stats: { goalsAgainst: 5 } }, { player_id: goalie, stats: { goals: "1" } }, { player_id: goalie, stats: { other: 1 } }] as any[])
      expect((await importStats(team, [good, bad])).done, JSON.stringify(bad)).toBe(false);
    expect(await q("select 1 from imported_stats")).toEqual([]);
  });

  it("is for Owners and Admins only, and hidden stats stay hidden", async () => {
    for (const email of ["coach@demo.test", "volunteer@demo.test", "parent@demo.test"]) {
      await become(email);
      await expect(importStats(team, [{ player_id: skater, stats: { goals: 1 } }])).rejects.toMatchObject({ url: expect.stringContaining("error") });
      await expect(removeImportedStats(team)).rejects.toMatchObject({ url: expect.stringContaining("error") });
    }
    expect(await q("select 1 from imported_stats")).toEqual([]);
    await become("admin@demo.test");
    expect((await importStats(team, [{ player_id: skater, stats: { plus: 9, minus: 1, extraPlusMinus: 0, fow: 9, fol: 1 } }])).done).toBe(true);
    const row = (await rowsFor("parent@demo.test")).find((r) => r.id === skater)!;
    for (const key of ["plus", "minus", "plusMinus", "faceoffPct"]) expect(row.values).not.toHaveProperty(key);
  });

  it("offers every name on the roster and counts the games already tracked", async () => {
    const info = await statsImportInfo(season);
    expect(info.players.find((p) => p.id === skater)!.names).toHaveLength(2);
    expect(info.trackedGames).toBe((await one("select count(*)::int as n from game where stage = 'locked'"))!.n);
  });
});
