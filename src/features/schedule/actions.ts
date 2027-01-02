"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, field, requireTeam, teamContext } from "@/lib/context";
import { inTransaction, isUuid, one, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { dayKey, timeKey, zonedToUtc } from "@/lib/time";
import { fetchCalendar, parseIcs, type ImportedEvent } from "./ical";
import { applyImport, findOpponent, refreshCalendar } from "./server";

const TYPES = ["game", "practice", "team_event", "gym", "other"];

export async function saveEvent(teamId: string, eventId: string | null, form: FormData) {
  const ctx = await requireTeam(teamId, "events.edit");
  const back = eventId ? `/t/${teamId}/events/${eventId}` : `/t/${teamId}/calendar`;
  const tz = ctx.team.time_zone;
  const type = field(form, "type"), date = field(form, "date"), start = field(form, "start"), end = field(form, "end");
  const opponent = field(form, "opponent");
  if (!TYPES.includes(type) || !/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end))
    fail(back, "Choose a type, date, start and end time.");
  if (end <= start) fail(back, "The end time must be after the start time.");
  if (type === "game" && !opponent) fail(back, "Enter the opponent for a game.");
  const homeAway = field(form, "home_away") === "away" ? "away" : "home";
  const title = field(form, "title").slice(0, 200) ||
    (type === "game" ? `${homeAway === "home" ? "vs" : "@"} ${opponent}` : type === "gym" ? "Team gym session" : type === "team_event" ? "Team event" : type === "practice" ? "Practice" : "Event");
  const starts = zonedToUtc(date, start, tz), ends = zonedToUtc(date, end, tz);
  const location = field(form, "location").slice(0, 200), notes = field(form, "notes").slice(0, 2000);

  let id = eventId;
  if (!id) {
    id = (await one<{ id: string }>(
      `insert into event (team_id, season_id, type, title, starts_at, ends_at, location, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [teamId, ctx.season.id, type, title, starts, ends, location, notes]))!.id;
  } else {
    const old = isUuid(id) ? await one<any>("select * from event where id = $1 and team_id = $2", [id, teamId]) : undefined;
    if (!old) fail(`/t/${teamId}/calendar`, "Event not found.");
    const edited = new Set<string>(old.edited_fields);
    if (old.title !== title) edited.add("title");
    if (dayKey(old.starts_at, tz) !== date || timeKey(old.starts_at, tz) !== start || timeKey(old.ends_at, tz) !== end) edited.add("time");
    if (old.location !== location) edited.add("location");
    if (old.notes !== notes) edited.add("notes");
    await q(`update event set type = $2, title = $3, starts_at = $4, ends_at = $5, location = $6, notes = $7,
             edited_fields = $8, needs_review = false where id = $1`, [id, type, title, starts, ends, location, notes, [...edited]]);
  }
  const game = await one<{ id: string; stage: string }>("select id, stage from game where event_id = $1", [id]);
  if (type === "game") {
    const oppId = await findOpponent(teamId, opponent);
    if (game) await q("update game set opponent_id = $2, home_away = $3 where id = $1", [game.id, oppId, homeAway]);
    else await q("insert into game (event_id, team_id, opponent_id, home_away) values ($1,$2,$3,$4)", [id, teamId, oppId, homeAway]);
  } else if (game?.stage === "scheduled") {
    await inTransaction(async (tx) => {
      // A cancelled start leaves undone entries and a line in the change history.
      await tx.query("delete from game_event where game_id = $1", [game.id]);
      await tx.query("update change_log set game_id = null where game_id = $1", [game.id]);
      await tx.query("delete from game where id = $1", [game.id]);
    });
  }
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(`/t/${teamId}/events/${id}?message=Saved.`);
}

export async function setEventStatus(teamId: string, eventId: string, status: "cancelled" | "scheduled") {
  await requireTeam(teamId, "events.edit");
  await q(`update event set status = $3, edited_fields = array(select distinct unnest(edited_fields || '{status}'))
           where id = $1 and team_id = $2`, [eventId, teamId, status]);
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function answer(teamId: string, eventId: string, playerId: string, form: FormData) {
  const ctx = await teamContext(teamId);
  const back = `/t/${teamId}/events/${eventId}`;
  const manager = can(ctx.roles, "attendance.answerAny");
  if (!manager && !(can(ctx.roles, "attendance.answerOwn") && ctx.playerIds.includes(playerId)))
    fail(back, "You can only answer for your own players.");
  const event = isUuid(eventId) && isUuid(playerId)
    ? await one<{ starts_at: Date }>(
        `select e.starts_at from event e join roster_entry r on r.season_id = e.season_id and r.player_id = $3
         where e.id = $1 and e.team_id = $2`, [eventId, teamId, playerId])
    : undefined;
  if (!event) fail(back, "Event or player not found.");
  if (!manager && event.starts_at.getTime() < Date.now()) fail(back, "Answers close when the event starts.");
  const value = field(form, "answer");
  if (!["yes", "no", "maybe"].includes(value)) fail(back, "Choose Yes, No or Maybe.");
  const note = form.has("note") ? field(form, "note").slice(0, 300) : null;
  await q(`insert into attendance (event_id, player_id, answer, note, answered_by) values ($1,$2,$3,coalesce($4,''),$5)
           on conflict (event_id, player_id) do update set answer = excluded.answer, note = coalesce($4, attendance.note), answered_by = excluded.answered_by`,
    [eventId, playerId, value, note, ctx.user.id]);
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function correctAttendance(teamId: string, eventId: string, playerId: string, actual: "attended" | "absent") {
  const ctx = await requireTeam(teamId, "attendance.correct");
  const started = await one("select 1 from event where id = $1 and team_id = $2 and starts_at < now()", [eventId, teamId]);
  if (!started) return;
  await q(`insert into attendance (event_id, player_id, actual, corrected_by)
           select $1, id, $3, $4 from player where id = $2 and team_id = $5
           on conflict (event_id, player_id) do update set actual = excluded.actual, corrected_by = excluded.corrected_by`,
    [eventId, playerId, actual, ctx.user.id, teamId]);
  revalidatePath(`/t/${teamId}`, "layout");
}

export interface Preview { error?: string; message?: string; events?: (Omit<ImportedEvent, "start" | "end"> & { start: string })[] }

/** Step one shows what was found. Step two saves it. */
export async function importCalendar(teamId: string, _prev: Preview, form: FormData): Promise<Preview> {
  const ctx = await requireTeam(teamId, "events.edit");
  const url = field(form, "url");
  const file = form.get("file");
  try {
    let text: string;
    if (file instanceof File && file.size) {
      if (file.size > 2_000_000) return { error: "That file is too large." };
      text = await file.text();
    } else if (url) text = await fetchCalendar(url);
    else return { error: "Paste a calendar link or choose an .ics file." };
    const events = parseIcs(text, ctx.team.time_zone);
    if (!events.length) return { error: "No events found in the last six months or the coming year." };
    if (field(form, "intent") !== "import")
      return { events: events.map(({ start, end, ...e }) => ({ ...e, start: start.toISOString() })) };
    const r = await applyImport(teamId, events);
    if (url && !(file instanceof File && file.size))
      await q(`insert into calendar_source (team_id, url, last_checked_at, last_success_at) values ($1,$2,now(),now())
               on conflict (team_id) do update set url = excluded.url, last_checked_at = now(), last_success_at = now(), last_error = null`,
        [teamId, url]);
    revalidatePath(`/t/${teamId}`, "layout");
    return { message: `Imported: ${r.added} added, ${r.updated} updated, ${r.cancelled} cancelled.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The calendar couldn't be read." };
  }
}

export async function calendarRefresh(teamId: string) {
  await requireTeam(teamId, "events.edit");
  await refreshCalendar(teamId);
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function removeCalendar(teamId: string) {
  await requireTeam(teamId, "events.edit");
  await q("delete from calendar_source where team_id = $1", [teamId]);
  revalidatePath(`/t/${teamId}/settings`);
}
