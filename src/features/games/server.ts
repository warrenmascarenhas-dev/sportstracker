import { z } from "zod";
import { getDb, inTransaction, isUuid, one, q } from "@/lib/db";
import { can, canRecord, type TrackStat } from "@/lib/permissions";
import type { TeamContext } from "@/lib/context";
import { computeGame, gameStatRows, momentum, type GameEvent, type Lineup } from "@/sports/hockey/stats";
import { liveRoster } from "./liveRoster";
import { pageStat, periodName, type GameView, type Op, type OpResult, type ViewPlayer } from "./types";

export interface Game {
  id: string; event_id: string; team_id: string; opponent_id: string; opponent: string; season_id: string;
  stage: GameView["game"]["stage"]; home_away: "home" | "away"; lineup: Lineup | null;
  shootout_winner: "us" | "them" | null; ended_at: Date | null; starts_at: Date; location: string; event_status: string;
}

export const GAME_SELECT = `select g.*, o.name as opponent, e.starts_at, e.location, e.season_id, e.status as event_status
  from game g join event e on e.id = g.event_id join opponent o on o.id = g.opponent_id`;

export async function loadGame(gameId: string, teamId?: string): Promise<Game | null> {
  if (!isUuid(gameId)) return null;
  const game = await one<Game>(`${GAME_SELECT} where g.id = $1`, [gameId]);
  return game && (!teamId || game.team_id === teamId) ? game : null;
}

const toEvent = (r: any): GameEvent => ({
  id: r.id, type: r.type, side: r.side, strength: r.strength, players: r.players, details: r.details,
  occurredAt: new Date(r.occurred_at).getTime(), periodOverride: r.period_override,
  needsDetails: r.needs_details, voided: !!r.voided_at, recordedBy: r.recorded_by, version: r.version,
});

export async function loadEvents(gameId: string): Promise<GameEvent[]> {
  const rows = await q("select * from game_event where game_id = $1 and not held and voided_at is null order by occurred_at, id", [gameId]);
  return rows.map(toEvent);
}

export async function rosterPlayers(seasonId: string): Promise<ViewPlayer[]> {
  return q<ViewPlayer>(
    `select p.id, coalesce(p.preferred_name, p.first_name) || ' ' || p.last_name as name,
            r.jersey_number as number, r.position
     from roster_entry r join player p on p.id = r.player_id
     where r.season_id = $1 order by r.jersey_number nulls last, p.last_name`, [seasonId]);
}

export const goalieSet = (players: ViewPlayer[]) => new Set(players.filter((p) => p.position === "G").map((p) => p.id));

export async function assignedStats(gameId: string, userId: string): Promise<TrackStat[]> {
  return (await q<{ stat: TrackStat }>("select stat from tracker_assignment where game_id = $1 and user_id = $2", [gameId, userId])).map((r) => r.stat);
}

export async function gameState(ctx: TeamContext, game: Game): Promise<GameView> {
  const [events, players, assigned] = await Promise.all([
    loadEvents(game.id), rosterPlayers(game.season_id), assignedStats(game.id, ctx.user.id),
  ]);
  const stats = computeGame(events, game.lineup, goalieSet(players));
  const staff = can(ctx.roles, "stats.seeAll");
  const open = game.stage !== "scheduled";
  // After the game ends only an Owner or Admin can correct the stats.
  const closed = game.stage === "ended" || game.stage === "locked";
  const may = (s: TrackStat) => open && canRecord(ctx.roles, assigned, s) && (!closed || can(ctx.roles, "game.lock"));
  const tracks = canRecord(ctx.roles, assigned, "goals") || canRecord(ctx.roles, assigned, "shots") || canRecord(ctx.roles, assigned, "faceoffs");
  const level = staff ? "staff" : tracks ? "tracker" : "follower";

  const showNumber = ctx.visible.has("number");
  const nameOf = (id: string) => {
    const p = players.find((x) => x.id === id);
    if (!p) return "Unknown";
    return showNumber && p.number != null ? `#${p.number} ${p.name}` : p.name;
  };
  const feed = stats.events.flatMap((e) => {
    const base = { id: e.id, at: e.occurredAt, period: e.period };
    if (e.type === "period_start") return [{ ...base, text: `${periodName(e.period)} started` }];
    if (e.type === "period_end") return [{ ...base, text: `${periodName(e.period)} ended` }];
    if (e.type !== "goal") return [];
    const type = e.strength === "full" || !e.strength ? "" : ` (${e.strength})`;
    if (e.side === "them") return [{ ...base, text: `Goal: ${game.opponent}${type}` }];
    const by = (role: string) => e.players.filter((p) => p.role === role).map((p) => nameOf(p.playerId));
    const assists = [...by("assist_1"), ...by("assist_2")];
    return [{ ...base, text: `GOAL! ${by("scorer")[0] ?? "Unknown scorer"}${type}`, sub: assists.length ? `Assists: ${assists.join(", ")}` : undefined }];
  });
  if (game.stage === "ended" || game.stage === "locked")
    feed.push({ id: "end", at: (feed.at(-1)?.at ?? 0) + 1, period: Math.max(1, stats.period - 1), text: "Game ended" });

  const chart = momentum(events, Date.now(), closed);

  // Strip what each person mustn't receive (docs/technical/live-sync.md, "Two live feeds").
  let visibleEvents: GameEvent[] = [];
  if (level === "staff") visibleEvents = events;
  else if (level === "tracker") {
    visibleEvents = events
      .filter((e) => e.type !== "faceoff" || assigned.includes("faceoffs"))
      .map((e) => (e.type === "goal" && !assigned.includes("goals") ? { ...e, players: e.players.filter((p) => p.role !== "on_ice") } : e));
  }

  return {
    game: {
      id: game.id, teamId: game.team_id, stage: game.stage, opponent: game.opponent, teamName: ctx.team.name,
      startsAt: game.starts_at.toISOString(), location: game.location, homeAway: game.home_away,
      timeZone: ctx.team.time_zone, shootoutWinner: game.shootout_winner,
    },
    serverNow: Date.now(),
    userId: ctx.user.id,
    can: { goals: may("goals"), shots: may("shots"), faceoffs: may("faceoffs"), correct: can(ctx.roles, "game.lock"),
      cancelStart: game.stage === "live" && can(ctx.roles, "game.cancelStart") },
    level,
    events: visibleEvents,
    lineup: level === "follower" ? null : game.lineup,
    players: level === "follower" ? [] : players,
    roster: open ? liveRoster(ctx, players, game.lineup?.dressed ?? [], stats) : [],
    summary: {
      score: stats.score, shots: stats.shots, period: stats.period, overtime: stats.overtime,
      feed: feed.reverse(), momentum: chart.points, milestones: chart.milestones,
    },
  };
}

const playerRef = z.object({
  playerId: z.string().uuid(),
  role: z.enum(["scorer", "assist_1", "assist_2", "on_ice", "faceoff", "penalized"]),
});
const eventSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["goal", "shot", "faceoff", "penalty", "goalie_change", "period_start", "period_end"]),
  side: z.enum(["us", "them"]).nullable(),
  strength: z.enum(["full", "powerplay", "shorthanded"]).nullable(),
  players: z.array(playerRef).max(20),
  details: z.object({
    location: z.enum(["center", "dz-L", "dz-R", "oz-L", "oz-R", "nzd-L", "nzd-R", "nzo-L", "nzo-R"]).nullish(),
    outcome: z.enum(["win", "loss", "draw"]).optional(),
    minutes: z.number().int().min(1).max(30).optional(),
    period: z.number().int().min(1).max(10).optional(),
    noPowerplay: z.boolean().optional(),
    goalieId: z.string().uuid().nullish(),
  }),
  occurredAt: z.number().int().positive(),
  periodOverride: z.number().int().min(1).max(10).nullish(),
  needsDetails: z.boolean().optional(),
  recordedBy: z.string(),
});
const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), event: eventSchema, reason: z.string().max(300).optional() }),
  z.object({ op: z.literal("void"), id: z.string().uuid(), at: z.number().int().optional(), reason: z.string().max(300).optional() }),
  z.object({
    op: z.literal("edit"), id: z.string().uuid(), baseVersion: z.number().int(),
    players: z.array(playerRef).max(20), strength: z.enum(["full", "powerplay", "shorthanded"]).nullable(),
    at: z.number().int().optional(), reason: z.string().max(300).optional(),
  }),
]);
export const opsSchema = z.object({ ops: z.array(z.unknown()).max(500) });

const reject = (reason: string): OpResult => ({ status: "rejected", reason });

/** Applies queued entries in order. Safe to send the same entries again. */
export async function applyOps(ctx: TeamContext, gameId: string, rawOps: unknown[]): Promise<OpResult[]> {
  const results: OpResult[] = [];
  let changedLocked = false;
  for (const raw of rawOps) {
    const parsed = opSchema.safeParse(raw);
    if (!parsed.success) { results.push(reject("The entry wasn't understood.")); continue; }
    const game = await loadGame(gameId, ctx.team.id);
    if (!game) { results.push(reject("Game not found.")); continue; }
    const result = await applyOne(ctx, game, parsed.data as Op);
    if (result.status === "ok" && game.stage === "locked") changedLocked = true;
    results.push(result);
  }
  if (changedLocked) await recalc(gameId);
  return results;
}

async function applyOne(ctx: TeamContext, game: Game, op: Op): Promise<OpResult> {
  const assigned = await assignedStats(game.id, ctx.user.id);
  const manager = can(ctx.roles, "game.lock");
  const locked = game.stage === "locked";
  if (game.stage === "scheduled") return reject("Tracking hasn't started for this game.");
  const correcting = manager && !!op.reason?.trim();
  // Entries made before the game ended still count when they arrive late, for example from a phone that was offline.
  const madeInTime = (at?: number) => at != null && game.ended_at != null && at <= game.ended_at.getTime();
  const tooLate = (at?: number) => game.stage === "ended" && !madeInTime(at) && !correcting;
  const closedMessage = "The game has ended. Tracking is closed.";
  const log = async (action: string, details: object) => {
    if (locked || (game.stage === "ended" && op.reason))
      await q("insert into change_log (team_id, game_id, user_id, action, reason, details) values ($1,$2,$3,$4,$5,$6)",
        [game.team_id, game.id, ctx.user.id, action, op.reason ?? "", details]);
  };

  if (op.op === "add") {
    const e = op.event;
    const existing = await one<{ game_id: string }>("select game_id from game_event where id = $1", [e.id]);
    if (existing) return existing.game_id === game.id ? { status: "ok" } : reject("Duplicate id.");
    if (!canRecord(ctx.roles, assigned, pageStat[e.type])) return reject(`You aren't assigned to track ${pageStat[e.type]}.`);
    if (tooLate(e.occurredAt)) return reject(closedMessage);
    if ((e.type === "goal" || e.type === "shot" || e.type === "penalty") && !e.side) return reject("Choose a team.");
    if (e.type === "faceoff" && (!e.details.outcome || !e.players.some((p) => p.role === "faceoff")))
      return reject("A faceoff needs a player and an outcome.");
    const ids = [...new Set([...e.players.map((p) => p.playerId), ...(e.details.goalieId ? [e.details.goalieId] : [])])];
    if (ids.length) {
      const found = await q("select id from player where team_id = $1 and id = any($2::uuid[])", [game.team_id, ids]);
      if (found.length !== ids.length) return reject("That player isn't on this team.");
    }
    // Two trackers ending the same period: the second is ignored.
    if (e.type === "period_end" && e.details.period) {
      const ended = (await loadEvents(game.id)).filter((x) => x.type === "period_end").length;
      if (ended >= e.details.period) return { status: "ok" };
    }
    // After locking, only a correction with a reason changes official stats. Anything else waits.
    const held = locked && !correcting;
    const occurred = Math.min(e.occurredAt, Date.now() + 60_000);
    const open = await inTransaction(async (tx) => {
      // Check again under a lock, in case the start is being cancelled at this moment.
      const { rows } = await tx.query("select 1 from game where id = $1 and stage <> 'scheduled' for key share", [game.id]);
      if (!rows.length) return false;
      await tx.query(
        `insert into game_event (id, game_id, team_id, type, side, strength, players, details, occurred_at, recorded_by,
           period_override, needs_details, held)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (id) do nothing`,
        [e.id, game.id, game.team_id, e.type, e.side, e.type === "goal" ? (e.strength ?? "full") : null,
         JSON.stringify(e.players), e.details, new Date(occurred), ctx.user.id,
         manager ? (e.periodOverride ?? null) : null, !!e.needsDetails, held]);
      return true;
    });
    if (!open) return reject("Tracking hasn't started for this game.");
    if (held) return { status: "held", reason: "The game is locked. An Owner or Admin needs to accept this." };
    await log("add", { type: e.type, side: e.side });
    return { status: "ok" };
  }

  const row = await one("select * from game_event where id = $1 and game_id = $2", [op.id, game.id]);
  if (!row) return reject("That entry no longer exists.");
  if (!canRecord(ctx.roles, assigned, pageStat[row.type as GameEvent["type"]]))
    return reject(`You aren't assigned to track ${pageStat[row.type as GameEvent["type"]]}.`);
  if (locked && !correcting) return reject("The game is locked. Corrections need a reason.");
  if (tooLate(op.at)) return reject(closedMessage);

  if (op.op === "void") {
    if (row.recorded_by !== ctx.user.id && !manager) return reject("You can only undo your own entries.");
    if (row.voided_at) return { status: "ok" };
    await q("update game_event set voided_at = now(), voided_by = $2, held = false where id = $1", [op.id, ctx.user.id]);
    await log("remove", { type: row.type, side: row.side });
    return { status: "ok" };
  }

  if (row.type !== "goal" || row.voided_at) return reject("Only goals can be edited.");
  const same = JSON.stringify(row.players) === JSON.stringify(op.players) && row.strength === op.strength;
  if (row.version !== op.baseVersion)
    return same ? { status: "ok" } : reject("Someone else changed this goal. Check the latest version and try again.");
  await q("update game_event set players = $2, strength = $3, needs_details = false, version = version + 1 where id = $1",
    [op.id, JSON.stringify(op.players), op.strength]);
  await log("edit", { type: "goal" });
  return { status: "ok" };
}

/** Rewrites the saved per-player stats for a locked game. */
export async function recalc(gameId: string) {
  const game = await loadGame(gameId);
  if (!game) return;
  const events = await loadEvents(gameId);
  const players = await rosterPlayers(game.season_id);
  const rows = gameStatRows(events, game.lineup, goalieSet(players));
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.query("delete from player_game_stats where game_id = $1", [gameId]);
    for (const [playerId, stats] of rows)
      await tx.query("insert into player_game_stats (game_id, player_id, stats) values ($1,$2,$3)", [gameId, playerId, stats]);
  });
}
