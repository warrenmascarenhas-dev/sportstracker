"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, field, requireTeam, teamContext } from "@/lib/context";
import { inTransaction, isUuid, q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { playerRow as row, statRows } from "./schema";
import type { ImportedStats } from "./statSheet";
import { upsertPlayer as upsert } from "./upsert";

export type PlayerRow = z.infer<typeof row>;

const fromForm = (form: FormData) => ({
  first_name: field(form, "first_name"),
  last_name: field(form, "last_name"),
  jersey_number: field(form, "jersey_number") === "" ? null : Number(field(form, "jersey_number")),
  position: field(form, "position") as PlayerRow["position"],
  shoots: (field(form, "shoots") || null) as PlayerRow["shoots"],
});

export async function addPlayer(teamId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "roster.edit");
  const parsed = row.safeParse(fromForm(form));
  if (!parsed.success) fail(`/t/${teamId}/roster`, "Enter a name, a position and a number from 0 to 99.");
  try { await upsert(teamId, ctx.season.id, parsed.data); }
  catch (e) { fail(`/t/${teamId}/roster`, (e as Error).message); }
  revalidatePath(`/t/${teamId}/roster`);
}

export async function importPlayers(teamId: string, rows: PlayerRow[]) {
  const ctx = await requireTeam(teamId, "roster.edit");
  const parsed = z.array(row).min(1).max(100).safeParse(rows);
  if (!parsed.success) return { saved: 0, errors: ["Some rows are missing a name or position."] };
  const errors: string[] = [];
  let saved = 0;
  for (const p of parsed.data) {
    try { await upsert(teamId, ctx.season.id, p); saved++; }
    catch (e) { errors.push((e as Error).message); }
  }
  revalidatePath(`/t/${teamId}/roster`);
  return { saved, errors };
}

/** Saves stats from a file as the players' totals from outside the app. Stats the file doesn't have stay as they were. */
export async function importStats(teamId: string, rows: { player_id: string; stats: ImportedStats }[]) {
  const ctx = await requireTeam(teamId, "roster.edit");
  const parsed = statRows.safeParse(rows);
  const ids = new Set(parsed.data?.map((r) => r.player_id));
  if (!parsed.success || ids.size !== parsed.data.length) return { done: false, message: "Some rows have a problem. Nothing was saved." };
  const saved = await inTransaction(async (tx) => {
    const known = await tx.query("select player_id from roster_entry where season_id = $1 and player_id = any($2::uuid[])", [ctx.season.id, [...ids]]);
    if (known.rows.length !== ids.size) return false;
    await tx.query(
      `insert into imported_stats (season_id, player_id, stats, imported_by)
       select $1, x.player_id, x.stats, $3 from jsonb_to_recordset($2::jsonb) as x(player_id uuid, stats jsonb)
       on conflict (season_id, player_id) do update
         set stats = imported_stats.stats || excluded.stats, imported_by = excluded.imported_by, imported_at = now()`,
      [ctx.season.id, JSON.stringify(parsed.data), ctx.user.id]);
    await tx.query("insert into change_log (team_id, user_id, action, details) values ($1,$2,'stats.import',$3)",
      [teamId, ctx.user.id, JSON.stringify({ season_id: ctx.season.id, rows: parsed.data })]);
    return true;
  });
  if (!saved) return { done: false, message: "Someone in the file is no longer on the roster. Nothing was saved. Reload the page and try again." };
  revalidatePath(`/t/${teamId}/roster`);
  return { done: true, message: `Saved stats for ${ids.size} player${ids.size === 1 ? "" : "s"}.` };
}

export async function removeImportedStats(teamId: string) {
  const ctx = await requireTeam(teamId, "roster.edit");
  await inTransaction(async (tx) => {
    const removed = await tx.query("delete from imported_stats where season_id = $1 returning player_id, stats", [ctx.season.id]);
    if (removed.rows.length) await tx.query("insert into change_log (team_id, user_id, action, details) values ($1,$2,'stats.import_removed',$3)",
      [teamId, ctx.user.id, JSON.stringify({ season_id: ctx.season.id, rows: removed.rows })]);
  });
  revalidatePath(`/t/${teamId}/roster`);
  return { done: true, message: "Imported stats were removed." };
}

export async function savePlayer(teamId: string, playerId: string, form: FormData) {
  const ctx = await teamContext(teamId);
  const path = `/t/${teamId}/players/${playerId}`;
  const manager = can(ctx.roles, "roster.edit");
  if (!isUuid(playerId) || (!manager && !ctx.playerIds.includes(playerId))) fail(path, "You can't edit this player.");
  const preferred = field(form, "preferred_name").slice(0, 60) || null;
  await q("update player set preferred_name = $3 where id = $1 and team_id = $2", [playerId, teamId, preferred]);
  if (manager) {
    const parsed = row.safeParse(fromForm(form));
    if (!parsed.success) fail(path, "Check the name, position and number.");
    try { await upsert(teamId, ctx.season.id, parsed.data, playerId); }
    catch (e) { fail(path, (e as Error).message); }
    const active = form.get("active") === "on";
    await q(`update roster_entry set active = $3, active_to = case when $3 then null else coalesce(active_to, now()) end
             where season_id = $1 and player_id = $2`, [ctx.season.id, playerId, active]);
  }
  redirect(`${path}?message=Saved.`);
}
