"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, field, requireTeam } from "@/lib/context";
import { inTransaction, isUuid, one, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey } from "@/lib/time";
import type { Lineup } from "@/sports/hockey/stats";
import { publish } from "./live";
import { assignedStats, goalieSet, loadEvents, loadGame, recalc, rosterPlayers } from "./server";

const insertEvent = (gameId: string, teamId: string, type: string, details: object, userId: string) =>
  q(`insert into game_event (id, game_id, team_id, type, details, occurred_at, recorded_by) values ($1,$2,$3,$4,$5,now(),$6)`,
    [randomUUID(), gameId, teamId, type, details, userId]);

export async function saveSetup(teamId: string, gameId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "game.setup");
  const path = `/t/${teamId}/games/${gameId}/setup`;
  const game = await loadGame(gameId, teamId);
  if (!game) fail(`/t/${teamId}/games`, "Game not found.");
  if (game.stage === "ended" || game.stage === "locked") fail(path, "The game has ended. The lineup is locked.");
  const players = await rosterPlayers(game.season_id);
  const goalies = goalieSet(players);
  const known = new Set(players.map((p) => p.id));
  const dressed = form.getAll("dressed").map(String).filter((id) => known.has(id));
  const used = new Set<string>();
  const unit = (name: string, size: number) => {
    const ids: string[] = [];
    for (let i = 0; i < size; i++) {
      const id = field(form, `${name}-${i}`);
      if (!id) continue;
      if (!dressed.includes(id) || goalies.has(id)) fail(path, "Lines can only use dressed skaters.");
      if (used.has(id)) fail(path, "A player is in two lines or pairs.");
      used.add(id);
      ids.push(id);
    }
    return ids;
  };
  const lines = [0, 1, 2, 3].map((n) => unit(`line${n}`, 3)).filter((u) => u.length);
  // Remember which spot each forward was in, so a short line doesn't slide over.
  const spots = [0, 1, 2, 3].map((n) => [0, 1, 2].map((i) => field(form, `line${n}-${i}`))).filter((u) => u.some(Boolean));
  const pairs = [0, 1, 2].map((n) => unit(`pair${n}`, 2)).filter((u) => u.length);

  // Keep lines that were changed mid-game so their goals still count.
  const old = game.lineup;
  const pastUnits = [...(old?.pastUnits ?? [])];
  if (old && game.stage !== "scheduled")
    pastUnits.push(...old.lines.map((p) => ({ kind: "line" as const, players: p })), ...old.pairs.map((p) => ({ kind: "pair" as const, players: p })));
  const lineup: Lineup = { dressed, lines, spots, pairs, pastUnits };
  await q("update game set lineup = $2 where id = $1", [gameId, lineup]);

  if (can(ctx.roles, "game.assign")) {
    for (const stat of ["goals", "shots", "faceoffs"]) {
      const userId = field(form, `tracker-${stat}`);
      await q("delete from tracker_assignment where game_id = $1 and stat = $2", [gameId, stat]);
      if (isUuid(userId) && (await one(
        "select 1 from membership where team_id = $1 and user_id = $2 and status = 'active' and 'contributor' = any(roles)", [teamId, userId])))
        await q("insert into tracker_assignment values ($1,$2,$3)", [gameId, stat, userId]);
    }
  }

  if (field(form, "intent") === "start" && game.stage === "scheduled") {
    const tz = ctx.team.time_zone;
    const goalie = field(form, "goalie");
    if (dayKey(new Date(), tz) < dayKey(game.starts_at, tz)) fail(path, "Tracking opens on game day.");
    if (game.event_status === "cancelled") fail(path, "This game is cancelled.");
    if (!goalies.has(goalie) || !dressed.includes(goalie)) fail(path, "Choose a dressed starting goalie.");
    const started = await q("update game set stage = 'live', started_at = now() where id = $1 and stage = 'scheduled' returning id", [gameId]);
    if (started.length) {
      await insertEvent(gameId, teamId, "goalie_change", { goalieId: goalie }, ctx.user.id);
      await insertEvent(gameId, teamId, "period_start", {}, ctx.user.id);
    }
  }
  publish(gameId);
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(field(form, "intent") === "start" ? `/t/${teamId}/games/${gameId}` : `${path}?message=Lineup saved.`);
}

/** Puts a game started by accident back to not started. Refused once anything counts towards the stats. */
export async function cancelStart(teamId: string, gameId: string) {
  const ctx = await requireTeam(teamId, "game.cancelStart");
  const path = `/t/${teamId}/games/${gameId}`;
  if (!(await loadGame(gameId, teamId))) fail(`/t/${teamId}/games`, "Game not found.");
  const problem = await inTransaction(async (tx) => {
    // The lock makes entries sent at the same moment wait. See applyOne.
    const { rows: [game] } = await tx.query<{ stage: string }>("select stage from game where id = $1 for update", [gameId]);
    if (game?.stage !== "live") return "This game isn't live.";
    const { rows: recorded } = await tx.query(
      "select 1 from game_event where game_id = $1 and voided_at is null and type in ('goal','shot','faceoff','penalty') limit 1", [gameId]);
    if (recorded.length) return "Something has been recorded in this game. Undo it first, then cancel the start.";
    await tx.query("update game_event set voided_at = now(), voided_by = $2 where game_id = $1 and voided_at is null", [gameId, ctx.user.id]);
    // Lines changed since the false start were never played.
    await tx.query("update game set stage = 'scheduled', started_at = null, lineup = lineup - 'pastUnits' where id = $1", [gameId]);
    await tx.query("insert into change_log (team_id, game_id, user_id, action) values ($1,$2,$3,'cancelled the start')", [teamId, gameId, ctx.user.id]);
    return "";
  });
  if (problem) fail(path, problem);
  publish(gameId);
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(`${path}?message=Start cancelled. The lineup and trackers are kept.`);
}

export async function finishGame(teamId: string, gameId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "game.view");
  const path = `/t/${teamId}/games/${gameId}`;
  const game = await loadGame(gameId, teamId);
  if (!game || game.stage !== "live") fail(path, "This game isn't live.");
  if (!can(ctx.roles, "game.recordAny") && !(await assignedStats(gameId, ctx.user.id)).includes("goals"))
    fail(path, "Only the goals tracker, an Owner or an Admin can end the game.");
  const period = Number(field(form, "period"));
  const ended = (await loadEvents(gameId)).filter((e) => e.type === "period_end").length;
  if (ended < period) await insertEvent(gameId, teamId, "period_end", { period }, ctx.user.id);
  const winner = field(form, "shootout");
  await q("update game set stage = 'ended', ended_at = now(), shootout_winner = $2 where id = $1",
    [gameId, winner === "us" || winner === "them" ? winner : null]);
  publish(gameId);
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(can(ctx.roles, "game.notes") ? `${path}/notes` : path);
}

export async function lockGame(teamId: string, gameId: string) {
  const ctx = await requireTeam(teamId, "game.lock");
  const game = await loadGame(gameId, teamId);
  if (!game || game.stage !== "ended") return;
  await q("update game set stage = 'locked', locked_at = now(), locked_by = $2 where id = $1", [gameId, ctx.user.id]);
  await recalc(gameId);
  publish(gameId);
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(`/t/${teamId}/games/${gameId}`);
}

export async function reviewHeld(teamId: string, gameId: string, eventId: string, accept: boolean) {
  const ctx = await requireTeam(teamId, "game.lock");
  if (!(await loadGame(gameId, teamId))) return;
  const rows = await q(
    accept
      ? "update game_event set held = false where id = $1 and game_id = $2 and held returning type"
      : "update game_event set held = false, voided_at = now(), voided_by = $3 where id = $1 and game_id = $2 and held returning type",
    accept ? [eventId, gameId] : [eventId, gameId, ctx.user.id]);
  if (rows.length) {
    await q("insert into change_log (team_id, game_id, user_id, action, details) values ($1,$2,$3,$4,$5)",
      [teamId, gameId, ctx.user.id, accept ? "accept late entry" : "reject late entry", rows[0]]);
    await recalc(gameId);
    publish(gameId);
  }
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function addNote(teamId: string, gameId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "game.notes");
  const body = field(form, "body").slice(0, 4000);
  if (body && (await loadGame(gameId, teamId)))
    await q("insert into game_note (game_id, author_id, body) values ($1,$2,$3)", [gameId, ctx.user.id, body]);
  revalidatePath(`/t/${teamId}/games/${gameId}/notes`);
  // "Submit and close" also makes the stats official. lockGame checks the permission.
  if (field(form, "intent") === "close") await lockGame(teamId, gameId);
}

export async function editNote(teamId: string, gameId: string, noteId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "game.notes");
  const body = field(form, "body").slice(0, 4000);
  if (body && isUuid(noteId) && (await loadGame(gameId, teamId)))
    await q("update game_note set body = $4, edited_at = now() where id = $1 and game_id = $2 and author_id = $3",
      [noteId, gameId, ctx.user.id, body]);
  revalidatePath(`/t/${teamId}/games/${gameId}/notes`);
}
