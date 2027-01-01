"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PlayerRow } from "@/features/roster/actions";
import { playerRow } from "@/features/roster/schema";
import { upsertPlayer } from "@/features/roster/upsert";
import { endSession, isLocalRequest, requireUser, startSession, type User } from "@/lib/auth";
import { fail, field, requireTeam } from "@/lib/context";
import { isUuid, one, q } from "@/lib/db";
import { can, ROLES, STATS, type Role } from "@/lib/permissions";
import { isTimeZone } from "@/lib/time";
import { deleteTeamData } from "./deleteTeam";
import { hashToken as hash, newInvite } from "./invites";
import { imageType, MAX_LOGO_BYTES } from "./logo";

const safeNext = (next: string) => (/^\/(?!\/)/.test(next) && !next.includes("\\") ? next : "/");
const isEmail = (e: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e);

export async function signIn(form: FormData) {
  if (!(await isLocalRequest())) fail("/sign-in", "Test sign-in only works on this computer.");
  const email = field(form, "email").toLowerCase();
  if (!isEmail(email)) fail("/sign-in", "Enter a valid email address.");
  const user =
    (await one<{ id: string }>("select id from users where email = $1", [email])) ??
    (await one<{ id: string }>("insert into users (email, display_name) values ($1,$2) returning id",
      [email, field(form, "name") || email.split("@")[0]]));
  await startSession(user!.id);
  redirect(safeNext(field(form, "next")));
}

export async function signOut() {
  await endSession();
  redirect("/sign-in");
}

/** Creates the team and its first season, starting the person's own club if they have none. */
async function insertTeam(user: User, form: FormData): Promise<{ error: string; at: string } | { id: string; seasonId: string; name: string }> {
  const owned = await one<{ client_id: string }>("select client_id from client_owner where user_id = $1", [user.id]);
  // Someone with no team yet may start their own club. Otherwise only an Owner may add teams.
  const member = await one("select 1 from membership where user_id = $1 and status <> 'removed'", [user.id]);
  if (!owned && member) return { at: "/", error: "Only an Owner can create a team." };
  const name = field(form, "name"), tz = field(form, "time_zone"), season = field(form, "season");
  const start = field(form, "starts_on"), end = field(form, "ends_on");
  if (!name || !season || !start || !end || end < start || !isTimeZone(tz) || field(form, "sport") !== "hockey")
    return { at: "/teams/new", error: "Fill in every field. The season must end after it starts." };
  let clientId = owned?.client_id;
  if (!clientId) {
    clientId = (await one<{ id: string }>("insert into client (name) values ($1) returning id", [`${user.display_name}'s teams`]))!.id;
    await q("insert into client_owner values ($1,$2)", [clientId, user.id]);
  }
  const team = (await one<{ id: string }>("insert into team (client_id, name, time_zone, join_code) values ($1,$2,$3,$4) returning id",
    [clientId, name.slice(0, 80), tz, randomBytes(5).toString("hex")]))!;
  const { id: seasonId } = (await one<{ id: string }>("insert into season (team_id, name, starts_on, ends_on) values ($1,$2,$3,$4) returning id",
    [team.id, season.slice(0, 40), start, end]))!;
  return { id: team.id, seasonId, name: name.slice(0, 80) };
}

export async function createTeam(form: FormData) {
  const team = await insertTeam(await requireUser(), form);
  if ("error" in team) fail(team.at, team.error);
  redirect(`/t/${team.id}/settings?message=${encodeURIComponent("Team created. Invite people and add a schedule below, or skip for now.")}`);
}

const sheetLinks = z.array(z.object({ email: z.string().max(200).refine(isEmail), role: z.enum(["parent", "player"]), player: z.number().int().min(0) })).max(400);

export interface SheetTeam {
  id: string; name: string; saved: number; errors: string[];
  invites: { email: string; token: string; roles: Role[]; players: string[] }[];
}

/** A new team with its roster from a spreadsheet. `links` says whose email goes with which row of `rows`. */
export async function createTeamFromSheet(form: FormData, rows: PlayerRow[], links: z.infer<typeof sheetLinks>): Promise<SheetTeam | { error: string }> {
  const user = await requireUser();
  const players = z.array(playerRow).max(100).safeParse(rows), emails = sheetLinks.safeParse(links);
  if (!players.success || !emails.success) return { error: "Some rows in the spreadsheet can't be used. Check the names, numbers and email addresses." };
  const team = await insertTeam(user, form);
  if ("error" in team) return { error: team.error };

  const errors: string[] = [];
  const ids: (string | null)[] = [];
  for (const p of players.data) {
    try { ids.push(await upsertPlayer(team.id, team.seasonId, p)); }
    catch (e) { ids.push(null); errors.push((e as Error).message); }
  }

  // One link per address, even when it's on several rows.
  const byEmail = new Map<string, typeof emails.data>();
  for (const link of emails.data)
    if (ids[link.player]) byEmail.set(link.email.toLowerCase(), [...(byEmail.get(link.email.toLowerCase()) ?? []), link]);
  if (byEmail.size > 100) errors.push("Only the first 100 email addresses got an invite link.");
  const invites: SheetTeam["invites"] = [];
  for (const [email, mine] of [...byEmail].slice(0, 100)) {
    const roles = [...new Set<Role>(mine.map((l) => l.role))];
    const { id, token } = await newInvite(team.id, email, roles);
    for (const l of mine)
      await q("insert into invite_player values ($1,$2,$3) on conflict do nothing", [id, ids[l.player], l.role === "player" ? "self" : "parent"]);
    const names = [...new Set(mine.map((l) => `${players.data[l.player].first_name} ${players.data[l.player].last_name}`))];
    invites.push({ email, token, roles, players: names });
  }
  return { id: team.id, name: team.name, saved: new Set(ids.filter(Boolean)).size, errors, invites };
}

/** A settings change that has been checked: why it can't be saved, or the function that saves it. */
type Change = { error: string } | (() => Promise<void>);

function teamChange(teamId: string, form: FormData): Change {
  const name = field(form, "name"), tz = field(form, "time_zone");
  if (!name || !isTimeZone(tz)) return { error: "Enter a name and a valid time zone." };
  return async () => { await q("update team set name = $2, time_zone = $3 where id = $1", [teamId, name.slice(0, 80), tz]); };
}

export async function saveTeam(teamId: string, form: FormData) {
  await requireTeam(teamId, "team.manage");
  const change = teamChange(teamId, form);
  if (typeof change !== "function") fail(`/t/${teamId}/settings`, change.error);
  await change();
  revalidatePath(`/t/${teamId}`, "layout");
}

/** Returns a message if the logo can't be used. */
export async function saveLogo(teamId: string, form: FormData): Promise<string | undefined> {
  await requireTeam(teamId, "team.manage");
  const file = form.get("logo");
  if (!(file instanceof File) || !file.size) return "Choose a picture first.";
  if (file.size > MAX_LOGO_BYTES) return "That picture is too big. The limit is 2 MB.";
  const data = new Uint8Array(await file.arrayBuffer());
  const type = imageType(data);
  if (!type) return "Choose a PNG, JPG or WebP picture.";
  await q(`insert into team_logo (team_id, type, data) values ($1,$2,$3)
           on conflict (team_id) do update set type = excluded.type, data = excluded.data, version = gen_random_uuid()`, [teamId, type, data]);
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function removeLogo(teamId: string) {
  await requireTeam(teamId, "team.manage");
  await q("delete from team_logo where team_id = $1", [teamId]);
  revalidatePath(`/t/${teamId}`, "layout");
}

export async function addSeason(teamId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "team.manage");
  const name = field(form, "season"), start = field(form, "starts_on"), end = field(form, "ends_on");
  if (!name || !start || !end || end < start) fail(`/t/${teamId}/settings`, "Fill in the season name and dates.");
  const next = (await one<{ id: string }>("insert into season (team_id, name, starts_on, ends_on) values ($1,$2,$3,$4) returning id",
    [teamId, name.slice(0, 40), start, end]))!;
  if (form.get("copy"))
    await q(`insert into roster_entry (season_id, player_id, jersey_number, position, active_from)
             select $2, player_id, jersey_number, position, $3::date from roster_entry where season_id = $1 and active`,
      [ctx.season.id, next.id, start]);
  revalidatePath(`/t/${teamId}`, "layout");
}

function visibilityChange(teamId: string, form: FormData): Change {
  return async () => {
    for (const s of STATS)
      await q(`insert into stat_visibility values ($1,$2,$3) on conflict (team_id, stat_key) do update set visible = excluded.visible`,
        [teamId, s.key, form.get(s.key) === "on"]);
    await q("update team set own_stats_only = $2 where id = $1", [teamId, field(form, "scope") === "own"]);
  };
}

export async function saveVisibility(teamId: string, form: FormData) {
  await requireTeam(teamId, "team.manage");
  const change = visibilityChange(teamId, form);
  if (typeof change === "function") await change();
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(`/t/${teamId}/settings?message=${encodeURIComponent("Stat settings saved.")}`);
}

const grantable = (values: FormDataEntryValue[], isOwner: boolean) =>
  values.map(String).filter((r): r is Role => (ROLES as readonly string[]).includes(r) && (r !== "owner" || isOwner));

export async function createInvites(teamId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "team.manage");
  const file = form.get("file");
  let text = field(form, "emails");
  if (file instanceof File && file.size && file.size < 200_000) text += "\n" + (await file.text());
  const roles = grantable(form.getAll("role"), ctx.roles.includes("owner")).filter((r) => r !== "owner");
  if (!roles.length) fail(`/t/${teamId}/settings`, "Choose a role for the invites.");
  const all = [...new Set(text.split(/[\s,;]+/).map((e) => e.toLowerCase()).filter(Boolean))];
  const good = all.filter(isEmail).slice(0, 100);
  if (!good.length) fail(`/t/${teamId}/settings`, "No valid email addresses found.");
  const links: string[] = [];
  for (const email of good) {
    links.push(`${email}|${(await newInvite(teamId, email, roles)).token}`);
  }
  // No email service is connected locally, so the links are shown once for copying.
  const skipped = all.length - good.length;
  redirect(`/t/${teamId}/settings?invites=${encodeURIComponent(links.join(","))}` +
    (skipped ? `&error=${encodeURIComponent(`${skipped} invalid address(es) skipped.`)}` : ""));
}

export async function revokeInvite(teamId: string, inviteId: string) {
  await requireTeam(teamId, "team.manage");
  await q("update invite set revoked_at = now() where id = $1 and team_id = $2", [inviteId, teamId]);
  revalidatePath(`/t/${teamId}/settings`);
}

export async function acceptInvite(token: string) {
  const user = await requireUser(`/join/${token}`);
  const invite = await one<{ id: string; team_id: string; roles: Role[] }>(
    `select id, team_id, roles from invite where token_hash = $1 and email = $2
       and used_at is null and revoked_at is null and expires_at > now()`, [hash(token), user.email]);
  if (!invite) fail(`/join/${token}`, "This invite isn't valid for your address.");
  const membership = (await one<{ id: string }>(`insert into membership (team_id, user_id, roles, status) values ($1,$2,$3,'active')
           on conflict (team_id, user_id) do update set status = 'active',
             roles = array(select distinct unnest(case when membership.status = 'active' then membership.roles || excluded.roles else excluded.roles end))
           returning id`, [invite.team_id, user.id, invite.roles]))!;
  await q("insert into membership_player select $1, player_id, relationship from invite_player where invite_id = $2 on conflict do nothing",
    [membership.id, invite.id]);
  await q("update invite set used_at = now() where id = $1", [invite.id]);
  redirect(`/t/${invite.team_id}`);
}

export async function newJoinCode(teamId: string, enabled: boolean) {
  await requireTeam(teamId, "team.manage");
  await q("update team set join_code = $2 where id = $1", [teamId, enabled ? randomBytes(5).toString("hex") : null]);
  revalidatePath(`/t/${teamId}/settings`);
}

export async function requestJoin(code: string, form: FormData) {
  const user = await requireUser(`/join/${code}`);
  const team = await one<{ id: string }>("select id from team where join_code = $1 and archived_at is null", [code]);
  const role = field(form, "role");
  if (!team || !["parent", "player", "contributor"].includes(role)) fail(`/join/${code}`, "That code isn't valid.");
  await q(`insert into membership (team_id, user_id, roles, status, request_note) values ($1,$2,$3,'pending',$4)
           on conflict (team_id, user_id) do update set roles = excluded.roles, status = 'pending', request_note = excluded.request_note
           where membership.status <> 'active'`,
    [team.id, user.id, [role], field(form, "player_name").slice(0, 100)]);
  redirect(`/join/${code}?sent=1`);
}

export async function saveMember(teamId: string, membershipId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "team.manage");
  const path = `/t/${teamId}/settings`;
  const m = isUuid(membershipId)
    ? await one<{ id: string }>("select id from membership where id = $1 and team_id = $2", [membershipId, teamId])
    : undefined;
  if (!m) fail(path, "Member not found.");
  if (field(form, "intent") === "remove") {
    await q("update membership set status = 'removed' where id = $1", [m.id]);
    await q("delete from membership_player where membership_id = $1", [m.id]);
  } else {
    const change = memberChange(teamId, m.id, ctx.roles.includes("owner"), form);
    if (typeof change !== "function") fail(path, change.error);
    await change();
  }
  revalidatePath(path);
}

/** Saves a member's roles and player links. This also approves someone who was waiting. */
function memberChange(teamId: string, membershipId: string, byOwner: boolean, form: FormData): Change {
  const roles = grantable(form.getAll("role"), byOwner).filter((r) => r !== "owner");
  if (!roles.length) return { error: "Choose at least one role." };
  return async () => {
    await q("update membership set roles = $2, status = 'active' where id = $1", [membershipId, roles]);
    // Old links go first, so a player chosen at the same time is kept.
    if (form.get("unlink")) await q("delete from membership_player where membership_id = $1", [membershipId]);
    const playerId = field(form, "player_id");
    if (isUuid(playerId) && (await one("select 1 from player where id = $1 and team_id = $2", [playerId, teamId])))
      await q("insert into membership_player values ($1,$2,$3) on conflict do nothing",
        [membershipId, playerId, roles.includes("parent") ? "parent" : "self"]);
  };
}

const settingsChanges = z.array(z.object({
  kind: z.enum(["team", "visibility", "member"]),
  id: z.string().optional(),
  entries: z.array(z.tuple([z.string().max(60), z.string().max(200)])).max(40),
})).min(1).max(300);
export type SettingsChange = z.infer<typeof settingsChanges>[number];

/** "Save all changes" in team settings. Everything is checked first, so one mistake saves nothing. */
export async function saveAll(teamId: string, changes: SettingsChange[]): Promise<{ error?: string }> {
  const ctx = await requireTeam(teamId, "team.manage");
  const parsed = settingsChanges.safeParse(changes);
  if (!parsed.success) return { error: "Those changes couldn't be read. Reload the page and try again." };
  const ready: (() => Promise<void>)[] = [];
  for (const { kind, id, entries } of parsed.data) {
    const form = new FormData();
    for (const [name, value] of entries) form.append(name, value);
    let change: Change;
    if (kind === "team") change = teamChange(teamId, form);
    else if (kind === "visibility") change = visibilityChange(teamId, form);
    else {
      // Waiting members are only approved with their own button.
      const m = id && isUuid(id) ? await one<{ name: string }>(
        `select u.display_name as name from membership m join users u on u.id = m.user_id
         where m.id = $1 and m.team_id = $2 and m.status = 'active'`, [id, teamId]) : undefined;
      if (!m) return { error: "That member is no longer on the team. Reload the page and try again." };
      change = memberChange(teamId, id!, ctx.roles.includes("owner"), form);
      if (typeof change !== "function") change = { error: `${m.name}: ${change.error}` };
    }
    if (typeof change !== "function") return { error: `${change.error} Nothing was saved.` };
    ready.push(change);
  }
  for (const save of ready) await save();
  revalidatePath(`/t/${teamId}`, "layout");
  return {};
}

export async function archiveTeam(teamId: string) {
  await requireTeam(teamId, "team.archive");
  await q("update team set archived_at = now() where id = $1", [teamId]);
  redirect("/home");
}

/** Permanent, unlike archiving. Also works on archived teams, so it checks ownership itself. */
export async function deleteTeam(teamId: string, form: FormData) {
  const user = await requireUser("/settings");
  const team = isUuid(teamId) && (await one<{ name: string }>(
    "select t.name from team t join client_owner c on c.client_id = t.client_id where t.id = $1 and c.user_id = $2", [teamId, user.id]));
  if (!team || !can(["owner"], "team.delete")) fail("/settings", "Only an Owner can delete a team.");
  if (field(form, "confirm") !== team.name.trim()) fail("/settings", "The name you typed doesn't match, so nothing was deleted.");
  await deleteTeamData(teamId, user.id);
  revalidatePath("/", "layout");
  redirect(`/settings?message=${encodeURIComponent(`${team.name} was deleted.`)}`);
}

/** Owners may make another Owner of the same club. */
export async function addOwner(teamId: string, form: FormData) {
  const ctx = await requireTeam(teamId, "member.makeOwner");
  if (!can(ctx.roles, "member.makeOwner")) return;
  const user = await one<{ id: string }>(
    "select u.id from users u join membership m on m.user_id = u.id where m.team_id = $1 and m.status = 'active' and u.email = $2",
    [teamId, field(form, "email").toLowerCase()]);
  if (!user) fail(`/t/${teamId}/settings`, "That person needs to be a team member first.");
  await q("insert into client_owner values ($1,$2) on conflict do nothing", [ctx.team.client_id, user.id]);
  revalidatePath(`/t/${teamId}/settings`);
}

export async function saveMySettings(form: FormData) {
  const user = await requireUser();
  await q("update users set display_name = $2, notify_practice = $3, notify_game = $4, notify_events = $5 where id = $1",
    [user.id, field(form, "display_name").slice(0, 80) || user.display_name,
     form.get("notify_practice") === "on", form.get("notify_game") === "on", form.get("notify_events") === "on"]);
  redirect("/settings?message=Saved.");
}
