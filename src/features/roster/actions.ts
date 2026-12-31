"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, field, requireTeam, teamContext } from "@/lib/context";
import { isUuid, one, q } from "@/lib/db";
import { can } from "@/lib/permissions";

const row = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  jersey_number: z.number().int().min(0).max(99).nullable(),
  position: z.enum(["C", "LW", "RW", "D", "G"]),
  shoots: z.enum(["L", "R"]).nullable(),
});
export type PlayerRow = z.infer<typeof row>;

const fromForm = (form: FormData) => ({
  first_name: field(form, "first_name"),
  last_name: field(form, "last_name"),
  jersey_number: field(form, "jersey_number") === "" ? null : Number(field(form, "jersey_number")),
  position: field(form, "position") as PlayerRow["position"],
  shoots: (field(form, "shoots") || null) as PlayerRow["shoots"],
});

async function upsert(teamId: string, seasonId: string, p: PlayerRow, playerId?: string) {
  const existing = playerId
    ? await one<{ id: string }>("select id from player where id = $1 and team_id = $2", [playerId, teamId])
    : await one<{ id: string }>("select id from player where team_id = $1 and lower(first_name) = lower($2) and lower(last_name) = lower($3)",
        [teamId, p.first_name, p.last_name]);
  if (p.jersey_number != null) {
    const taken = await one(
      "select 1 from roster_entry where season_id = $1 and jersey_number = $2 and active and player_id is distinct from $3::uuid",
      [seasonId, p.jersey_number, existing?.id ?? null]);
    if (taken) throw new Error(`Number ${p.jersey_number} is already taken (${p.first_name} ${p.last_name}).`);
  }
  let id = existing?.id;
  if (id) await q("update player set first_name = $2, last_name = $3, shoots = $4 where id = $1", [id, p.first_name, p.last_name, p.shoots]);
  else id = (await one<{ id: string }>("insert into player (team_id, first_name, last_name, shoots) values ($1,$2,$3,$4) returning id",
    [teamId, p.first_name, p.last_name, p.shoots]))!.id;
  await q(`insert into roster_entry (season_id, player_id, jersey_number, position) values ($1,$2,$3,$4)
           on conflict (season_id, player_id) do update set jersey_number = excluded.jersey_number, position = excluded.position`,
    [seasonId, id, p.jersey_number, p.position]);
}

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
