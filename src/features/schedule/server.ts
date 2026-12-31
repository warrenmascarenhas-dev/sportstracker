import { one, q } from "@/lib/db";
import { fetchCalendar, parseIcs, type ImportedEvent } from "./ical";

export async function findOpponent(teamId: string, name: string): Promise<string> {
  const clean = name.trim().slice(0, 100);
  const found = await one<{ id: string }>(
    `select id from opponent where team_id = $1 and (lower(name) = lower($2)
       or exists (select 1 from unnest(aliases) a where lower(a) = lower($2)))`, [teamId, clean]);
  return found?.id ?? (await one<{ id: string }>("insert into opponent (team_id, name) values ($1,$2) returning id", [teamId, clean]))!.id;
}

/** Updates changed events instead of copying them, and leaves hand edits alone. */
export async function applyImport(teamId: string, events: ImportedEvent[]) {
  const season = await one<{ id: string }>(
    "select id from season where team_id = $1 order by (current_date between starts_on and ends_on) desc, starts_on desc limit 1", [teamId]);
  let added = 0, updated = 0;
  for (const e of events) {
    const existing = await one<{ id: string; edited_fields: string[] }>(
      "select id, edited_fields from event where team_id = $1 and source = 'ical' and external_uid = $2", [teamId, e.uid]);
    let eventId = existing?.id;
    if (!existing) {
      eventId = (await one<{ id: string }>(
        `insert into event (team_id, season_id, type, title, starts_at, ends_at, location, notes, source, external_uid, needs_review)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'ical',$9,$10) returning id`,
        [teamId, season!.id, e.type, e.title, e.start, e.end, e.location, e.notes, e.uid, e.needsReview]))!.id;
      added++;
    } else {
      const keep = (f: string) => existing.edited_fields.includes(f);
      const rows = await q(
        `update event set title = case when $2 then title else $3 end,
           starts_at = case when $4 then starts_at else $5::timestamptz end,
           ends_at = case when $4 then ends_at else $6::timestamptz end,
           location = case when $7 then location else $8 end,
           notes = case when $9 then notes else $10 end, status = case when $11 then status else 'scheduled' end
         where id = $1 and ((not $2 and title <> $3) or (not $4 and (starts_at <> $5::timestamptz or ends_at <> $6::timestamptz))
           or (not $7 and location <> $8) or (not $9 and notes <> $10) or (not $11 and status <> 'scheduled'))
         returning id`,
        [existing.id, keep("title"), e.title, keep("time"), e.start, e.end, keep("location"), e.location, keep("notes"), e.notes, keep("status")]);
      if (rows.length) updated++;
    }
    if (e.type === "game" && e.opponent && !(await one("select 1 from game where event_id = $1", [eventId]))) {
      const type = await one<{ type: string }>("select type from event where id = $1", [eventId]);
      if (type?.type === "game")
        await q("insert into game (event_id, team_id, opponent_id, home_away) values ($1,$2,$3,$4)",
          [eventId, teamId, await findOpponent(teamId, e.opponent), e.homeAway]);
    }
  }
  // Events gone from the source are cancelled, never deleted. Past ones may simply have aged out.
  const cancelled = (await q(
    `update event set status = 'cancelled' where team_id = $1 and source = 'ical' and status = 'scheduled'
       and starts_at > now() and not (external_uid = any($2::text[])) returning id`, [teamId, events.map((e) => e.uid)])).length;
  return { added, updated, cancelled };
}

export async function refreshCalendar(teamId: string) {
  const source = await one<{ url: string }>("select url from calendar_source where team_id = $1", [teamId]);
  if (!source) return;
  try {
    const { time_zone } = (await one<{ time_zone: string }>("select time_zone from team where id = $1", [teamId]))!;
    await applyImport(teamId, parseIcs(await fetchCalendar(source.url), time_zone));
    await q("update calendar_source set last_checked_at = now(), last_success_at = now(), last_error = null where team_id = $1", [teamId]);
  } catch (err) {
    await q("update calendar_source set last_checked_at = now(), last_error = $2 where team_id = $1",
      [teamId, err instanceof Error ? err.message : "Update failed."]);
  }
}
