import { describe, expect, it } from "vitest";
import { endLabel, placeLabels } from "@/features/games/momentumLabels";
import { can, canRecord, visibleStats } from "@/lib/permissions";
import { computeGame, faceoffZones, gameResult, momentum, pct, plusMinusEffect, type GameEvent } from "@/sports/hockey/stats";

let n = 0;
const ev = (type: GameEvent["type"], at: number, extra: Partial<GameEvent> = {}): GameEvent => ({
  id: `e${++n}`, type, side: null, strength: null, players: [], details: {}, occurredAt: at, recordedBy: "u", ...extra,
});
const onIce = (...ids: string[]) => ids.map((playerId) => ({ playerId, role: "on_ice" as const }));
const lineup = { dressed: ["a", "b", "c", "d", "e", "g1", "g2"], lines: [["a", "b", "c"]], pairs: [["d", "e"]] };
const goalies = new Set(["g1", "g2"]);

describe("stats engine", () => {
  it("counts a full strength goal for: +1 each, one goal, one shot", () => {
    const s = computeGame([ev("goal", 10, { side: "us", strength: "full", players: [...onIce("a", "b", "c", "d", "e"), { playerId: "a", role: "scorer" }] })], lineup, goalies);
    expect(s.score).toEqual({ us: 1, them: 0 });
    expect(s.shots.us).toBe(1);
    expect(s.skaters.a).toMatchObject({ goals: 1, plus: 1 });
    expect(["b", "c", "d", "e"].map((id) => s.skaters[id].plus)).toEqual([1, 1, 1, 1]);
    expect(s.units.map((u) => u.goalsFor)).toEqual([1, 1]);
  });

  it("gives no minus on a goal against while shorthanded, and charges the goalie", () => {
    const s = computeGame([
      ev("goalie_change", 1, { details: { goalieId: "g1" } }),
      ev("goal", 10, { side: "them", strength: "shorthanded", players: onIce("a", "b") }),
    ], lineup, goalies);
    expect(s.skaters.a.minus).toBe(0);
    expect(s.goalies.g1).toEqual({ shotsAgainst: 1, goalsAgainst: 1 });
  });

  it("follows the plus/minus table", () => {
    expect([plusMinusEffect("us", "full"), plusMinusEffect("us", "powerplay"), plusMinusEffect("us", "shorthanded")]).toEqual([1, 0, 1]);
    expect([plusMinusEffect("them", "full"), plusMinusEffect("them", "powerplay"), plusMinusEffect("them", "shorthanded")]).toEqual([-1, -1, 0]);
  });

  it("splits faceoffs by zone, leaving out draws and missing locations", () => {
    const take = (location: GameEvent["details"]["location"], outcome: "win" | "loss" | "draw") => ev("faceoff", 1, { players: [{ playerId: "a", role: "faceoff" }], details: { location, outcome } });
    expect(faceoffZones([take("oz-L", "win"), take("oz-R", "loss"), take("center", "win"), take("nzd-L", "win"), take("nzo-R", "loss"), take("dz-L", "loss"), take("dz-L", "draw"), take(null, "win")]).a)
      .toEqual({ offensive: [1, 1], neutral: [2, 1], defensive: [0, 1] });
  });

  it("leaves draws out of faceoff %", () => {
    const events = [..."wwwwwwllllDD"].map((r, i) => ev("faceoff", i, {
      players: [{ playerId: "a", role: "faceoff" }], details: { outcome: r === "w" ? "win" : r === "l" ? "loss" : "draw" },
    }));
    const s = computeGame(events, lineup, goalies).skaters.a;
    expect(pct(s.fow, s.fow + s.fol)).toBe(60);
    expect(pct(0, 0)).toBeNull();
  });

  it("places shots with the right goalie and period, whatever order they arrive in", () => {
    const events = [
      ev("goalie_change", 0, { details: { goalieId: "g1" } }),
      ev("period_start", 1), ev("shot", 5, { side: "them" }), ev("period_end", 10),
      ev("period_start", 11), ev("goalie_change", 12, { details: { goalieId: "g2" } }), ev("shot", 15, { side: "them" }),
    ];
    for (const order of [events, [...events].reverse()]) {
      const s = computeGame(order, lineup, goalies);
      expect(s.goalies.g1.shotsAgainst).toBe(1);
      expect(s.goalies.g2.shotsAgainst).toBe(1);
      expect(s.periods[2].shotsThem).toBe(1);
      expect(s.shots.them).toBe(2);
    }
  });

  it("moves to the next period when one ends, and only counts a fourth as overtime", () => {
    const end = (at: number) => ev("period_end", at);
    const three = [ev("period_start", 0), end(10), ev("shot", 15, { side: "us" }), end(20), end(30)];
    const s = computeGame(three, lineup, goalies);
    expect(s.periods[2].shotsUs).toBe(1);
    expect(s).toMatchObject({ period: 4, overtime: false });
    expect(computeGame([...three, end(40)], lineup, goalies).overtime).toBe(true);
  });

  it("ignores undone entries", () => {
    const s = computeGame([ev("goal", 10, { side: "us", strength: "full", players: onIce("a"), voided: true })], lineup, goalies);
    expect(s.score.us).toBe(0);
    expect(s.shots.us).toBe(0);
    expect(s.skaters.a.plus).toBe(0);
  });

  it("counts powerplay chances from penalties, not matching ones", () => {
    const s = computeGame([
      ev("penalty", 1, { side: "them" }), ev("penalty", 2, { side: "them", details: { noPowerplay: true } }), ev("penalty", 3, { side: "us" }),
    ], lineup, goalies);
    expect(s.special).toMatchObject({ ppOpportunities: 1, timesShorthanded: 1 });
  });

  it("records overtime and shootout losses", () => {
    expect(gameResult({ us: 1, them: 2 }, true, null)).toBe("OTL");
    expect(gameResult({ us: 2, them: 2 }, true, "them")).toBe("OTL");
    expect(gameResult({ us: 2, them: 2 }, false, null)).toBe("T");
  });

  it("halves momentum every three minutes of play", () => {
    const { points } = momentum([ev("period_start", 0), ev("shot", 0, { side: "us" })], 180_000);
    expect(points.at(-1)!.v).toBeCloseTo(0.5, 2);
  });

  it("marks goals, period ends and the game end on the momentum clock, leaving out breaks and undone goals", () => {
    const min = 60_000;
    const events = [
      ev("period_start", 0), ev("goal", 2 * min, { side: "us" }), ev("goal", 3 * min, { side: "them", voided: true }), ev("period_end", 10 * min),
      ev("period_start", 20 * min), ev("goal", 25 * min, { side: "them" }), ev("period_end", 30 * min),
    ];
    const marks = (over: boolean) => momentum(events, 99 * min, over).milestones.map((m) => [m.kind, m.side, m.t / min, m.period, `${m.score.us}-${m.score.them}`]);
    const played = [["goal", "us", 2, 1, "1-0"], ["period", null, 10, 1, "1-0"], ["goal", "them", 15, 2, "1-1"]];
    expect(marks(false)).toEqual([...played, ["period", null, 20, 2, "1-1"]]);
    expect(marks(true)).toEqual([...played, ["game", null, 20, 2, "1-1"]]);
  });
});

describe("momentum chart labels", () => {
  it("names period and game ends in capitals", () => {
    const ends = [1, 2, 3, 4, 5].map((period) => endLabel({ kind: "period", period }));
    expect(ends).toEqual(["END OF PERIOD ONE", "END OF PERIOD TWO", "END OF PERIOD THREE", "END OF OVERTIME", "END OF OVERTIME TWO"]);
    expect(endLabel({ kind: "game", period: 3 })).toBe("END OF GAME");
  });

  it("keeps labels inside the chart and stacks the ones that would overlap", () => {
    const spots = placeLabels([{ x: 0, width: 50 }, { x: 30, width: 50 }, { x: 200, width: 50 }], -10, 210);
    expect(spots).toEqual([{ left: -10, row: 0 }, { left: 5, row: 1 }, { left: 160, row: 0 }]);
  });
});

describe("permissions", () => {
  it("matches the table", () => {
    expect(can(["admin"], "member.makeOwner")).toBe(false);
    expect(can(["coach"], "game.lock")).toBe(false);
    expect(can(["coach"], "game.setup")).toBe(true);
    expect(canRecord(["contributor"], ["shots"], "goals")).toBe(false);
    expect(canRecord(["contributor"], ["shots"], "shots")).toBe(true);
    expect(canRecord(["coach"], [], "shots")).toBe(false);
  });
  it("hides plus/minus, faceoff and attendance from members by default", () => {
    const v = visibleStats(["parent"], {});
    expect(v.has("goals")).toBe(true);
    expect(v.has("plusMinus")).toBe(false);
    expect(visibleStats(["coach"], { goals: false }).has("plusMinus")).toBe(true);
    expect(visibleStats(["parent"], { goals: false }).has("goals")).toBe(false);
  });
});
