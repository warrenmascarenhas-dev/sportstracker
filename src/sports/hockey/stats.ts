// The one stats engine, shared by the device and the server. No database or screen code.
export const POSITIONS = ["C", "LW", "RW", "D", "G"] as const;
export type Side = "us" | "them";
export type Strength = "full" | "powerplay" | "shorthanded";
export type EventType =
  | "goal" | "shot" | "faceoff" | "penalty" | "goalie_change" | "period_start" | "period_end";
export type PlayerRole = "scorer" | "assist_1" | "assist_2" | "on_ice" | "faceoff" | "penalized";

export const LOCATIONS = [
  ["oz-L", "Offensive zone, left"], ["oz-R", "Offensive zone, right"],
  ["nzo-L", "Neutral zone offensive, left"], ["nzo-R", "Neutral zone offensive, right"],
  ["center", "Center ice"],
  ["nzd-L", "Neutral zone defensive, left"], ["nzd-R", "Neutral zone defensive, right"],
  ["dz-L", "Defensive zone, left"], ["dz-R", "Defensive zone, right"],
] as const;

export interface GameEvent {
  id: string;
  type: EventType;
  side: Side | null;
  strength: Strength | null;
  players: { playerId: string; role: PlayerRole }[];
  details: {
    location?: string | null;
    outcome?: "win" | "loss" | "draw";
    minutes?: number;
    /** Which period a period_end closes. */
    period?: number;
    noPowerplay?: boolean;
    goalieId?: string | null;
  };
  occurredAt: number;
  periodOverride?: number | null;
  needsDetails?: boolean;
  voided?: boolean;
  recordedBy: string;
  version?: number;
}

export interface Lineup {
  dressed: string[];
  lines: string[][];
  /** The same lines as LW, C, RW, with "" for an empty spot. Only the lineup form uses it. */
  spots?: string[][];
  pairs: string[][];
  pastUnits?: { kind: "line" | "pair"; players: string[] }[];
}

export interface Skater { goals: number; assists: number; plus: number; minus: number; fow: number; fol: number; fod: number }
export interface Goalie { shotsAgainst: number; goalsAgainst: number }
export interface UnitStat { kind: "line" | "pair"; players: string[]; goalsFor: number; goalsAgainst: number }

export const emptySkater = (): Skater => ({ goals: 0, assists: 0, plus: 0, minus: 0, fow: 0, fol: 0, fod: 0 });

export const pct = (num: number, den: number): number | null => (den === 0 ? null : Math.round((num / den) * 100));

export function liveEvents(events: GameEvent[]): GameEvent[] {
  return events.filter((e) => !e.voided).sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));
}

/** Period and goalie are worked out from the event order, so late entries land correctly. */
export function annotate(events: GameEvent[]) {
  const sorted = liveEvents(events);
  // Ending a period moves straight on to the next one.
  const ends = sorted.filter((e) => e.type === "period_end").map((e) => e.occurredAt);
  const changes = sorted.filter((e) => e.type === "goalie_change");
  return sorted.map((e) => {
    const period = e.periodOverride ?? 1 + ends.filter((t) => t < e.occurredAt).length;
    const change = [...changes].reverse().find((c) => c.occurredAt <= e.occurredAt) ?? changes[0];
    return { ...e, period, goalieId: change?.details.goalieId ?? null };
  });
}

/** Whether a goal changes our skaters' plus or minus. Strength is always our situation. */
export function plusMinusEffect(side: Side, strength: Strength): -1 | 0 | 1 {
  if (side === "us") return strength === "powerplay" ? 0 : 1;
  return strength === "shorthanded" ? 0 : -1;
}

export function computeGame(events: GameEvent[], lineup: Lineup | null, goalieIds: ReadonlySet<string> = new Set()) {
  const list = annotate(events);
  const score = { us: 0, them: 0 };
  const shots = { us: 0, them: 0 };
  const skaters: Record<string, Skater> = {};
  const goalies: Record<string, Goalie> = {};
  const periods: Record<number, { us: number; them: number; shotsUs: number; shotsThem: number }> = {};
  const special = { ppOpportunities: 0, ppGoals: 0, timesShorthanded: 0, shGoalsFor: 0, shGoalsAgainst: 0 };

  const units: UnitStat[] = [];
  const addUnit = (kind: "line" | "pair", players: string[]) => {
    const full = kind === "line" ? 3 : 2;
    if (players.length !== full) return;
    const key = [...players].sort().join();
    if (!units.some((u) => u.kind === kind && [...u.players].sort().join() === key))
      units.push({ kind, players, goalsFor: 0, goalsAgainst: 0 });
  };
  lineup?.lines.forEach((l) => addUnit("line", l));
  lineup?.pairs.forEach((p) => addUnit("pair", p));
  lineup?.pastUnits?.forEach((u) => addUnit(u.kind, u.players));

  const sk = (id: string) => (skaters[id] ??= emptySkater());
  const gl = (id: string) => (goalies[id] ??= { shotsAgainst: 0, goalsAgainst: 0 });
  lineup?.dressed.forEach((id) => { if (!goalieIds.has(id)) sk(id); });

  for (const e of list) {
    const p = (periods[e.period] ??= { us: 0, them: 0, shotsUs: 0, shotsThem: 0 });
    const side = e.side;
    if ((e.type === "shot" || e.type === "goal") && side) {
      shots[side]++;
      if (side === "us") p.shotsUs++; else p.shotsThem++;
      if (side === "them" && e.goalieId) gl(e.goalieId).shotsAgainst++;
    }
    if (e.type === "goal" && side) {
      const strength = e.strength ?? "full";
      score[side]++;
      p[side]++;
      if (side === "them" && e.goalieId) gl(e.goalieId).goalsAgainst++;
      if (side === "us" && strength === "powerplay") special.ppGoals++;
      if (side === "us" && strength === "shorthanded") special.shGoalsFor++;
      if (side === "them" && strength === "shorthanded") special.shGoalsAgainst++;
      for (const { playerId, role } of e.players) {
        if (role === "scorer") sk(playerId).goals++;
        if (role === "assist_1" || role === "assist_2") sk(playerId).assists++;
      }
      const onIce = new Set(e.players.filter((x) => x.role === "on_ice").map((x) => x.playerId));
      const effect = plusMinusEffect(side, strength);
      for (const id of onIce) {
        if (goalieIds.has(id) || effect === 0) continue;
        if (effect === 1) sk(id).plus++; else sk(id).minus++;
      }
      for (const u of units) {
        if (!u.players.every((id) => onIce.has(id))) continue;
        if (side === "us") u.goalsFor++; else u.goalsAgainst++;
      }
    }
    if (e.type === "faceoff") {
      for (const { playerId, role } of e.players) {
        if (role !== "faceoff") continue;
        const s = sk(playerId);
        if (e.details.outcome === "win") s.fow++;
        else if (e.details.outcome === "loss") s.fol++;
        else s.fod++;
      }
    }
    if (e.type === "penalty" && side && !e.details.noPowerplay) {
      if (side === "them") special.ppOpportunities++; else special.timesShorthanded++;
    }
  }

  const periodEnds = list.filter((e) => e.type === "period_end").length;
  return {
    events: list, score, shots, skaters, goalies, periods, special, units,
    /** The period being played. After the game, one more than the number played. */
    period: periodEnds + 1,
    overtime: periodEnds > 3,
  };
}

export const ZONES = [["offensive", "Offensive"], ["neutral", "Neutral"], ["defensive", "Defensive"]] as const;
export type Zone = (typeof ZONES)[number][0];
/** Faceoffs won and lost in each zone. */
export type ZoneRecord = Record<Zone, [won: number, lost: number]>;

/** Each player's faceoffs by zone. Draws, and faceoffs without a location, aren't counted. */
export function faceoffZones(events: GameEvent[]): Record<string, ZoneRecord> {
  const out: Record<string, ZoneRecord> = {};
  for (const e of liveEvents(events)) {
    const { location, outcome } = e.details;
    const player = e.players.find((p) => p.role === "faceoff")?.playerId;
    if (e.type !== "faceoff" || !player || !location || (outcome !== "win" && outcome !== "loss")) continue;
    const zone: Zone = location.startsWith("oz") ? "offensive" : location.startsWith("dz") ? "defensive" : "neutral";
    (out[player] ??= { offensive: [0, 0], neutral: [0, 0], defensive: [0, 0] })[zone][outcome === "win" ? 0 : 1]++;
  }
  return out;
}

export type Result = "W" | "L" | "T" | "OTL";
export function gameResult(score: { us: number; them: number }, overtime: boolean, shootoutWinner: Side | null): Result {
  if (shootoutWinner) return shootoutWinner === "us" ? "W" : "OTL";
  if (score.us > score.them) return "W";
  if (score.us === score.them) return "T";
  return overtime ? "OTL" : "L";
}

/** A moment marked on the momentum chart. The score is the one right after it. */
export interface Milestone { id: string; t: number; kind: "goal" | "period" | "game"; side: Side | null; period: number; score: { us: number; them: number } }

/**
 * Our recent shots minus theirs. Weight halves every three minutes; breaks between periods don't count.
 * Milestones share the same clock. Once the game is over, its last period end is the game end.
 */
export function momentum(events: GameEvent[], now: number, over = false, halfLifeMs = 180_000): { points: { t: number; v: number }[]; milestones: Milestone[] } {
  const list = annotate(events);
  const milestones: Milestone[] = [];
  const score = { us: 0, them: 0 };
  const points: { t: number; v: number }[] = [{ t: 0, v: 0 }];
  let clock = 0, value = 0, last: number | null = null, running = false;
  const advance = (to: number) => {
    if (running && last !== null && to > last) {
      const step = 15_000;
      for (let left = to - last; left > 0; left -= step) {
        const d = Math.min(step, left);
        clock += d;
        value *= Math.pow(0.5, d / halfLifeMs);
        points.push({ t: clock, v: value });
      }
    }
    last = to;
  };
  for (const e of list) {
    advance(e.occurredAt);
    if (e.type === "period_start") running = true;
    if (e.type === "period_end") running = false;
    else if (e.type === "shot" || e.type === "goal" || e.type === "faceoff" || e.type === "penalty") running = true;
    if ((e.type === "shot" || e.type === "goal") && e.side) {
      value += e.side === "us" ? 1 : -1;
      points.push({ t: clock, v: value });
    }
    if (e.type === "goal" && e.side) score[e.side]++;
    if ((e.type === "goal" && e.side) || e.type === "period_end")
      milestones.push({ id: e.id, t: clock, kind: e.type === "goal" ? "goal" : "period", side: e.side, period: e.period, score: { ...score } });
  }
  const final = milestones.findLast((m) => m.kind === "period");
  if (over && final) final.kind = "game";
  if (running) advance(Math.min(now, (last ?? now) + 1_200_000));
  return { points, milestones };
}

/** The per-player records saved when a game is locked. */
export function gameStatRows(events: GameEvent[], lineup: Lineup | null, goalieIds: ReadonlySet<string>) {
  const stats = computeGame(events, lineup, goalieIds);
  const rows = new Map<string, object>(Object.entries(stats.skaters));
  const dressed = (lineup?.dressed ?? []).filter((id) => goalieIds.has(id));
  for (const id of new Set([...dressed, ...Object.keys(stats.goalies)]))
    rows.set(id, { ...rows.get(id), ...(stats.goalies[id] ?? { shotsAgainst: 0, goalsAgainst: 0 }), goalie: true });
  return [...rows];
}
