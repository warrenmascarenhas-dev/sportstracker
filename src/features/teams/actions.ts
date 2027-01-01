"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, isLocalRequest, requireUser, startSession } from "@/lib/auth";
import { fail, field, requireTeam } from "@/lib/context";
import { isUuid, one, q } from "@/lib/db";
import { can, ROLES, STATS, type Role } from "@/lib/permissions";
import { isTimeZone } from "@/lib/time";
import { deleteTeamData } from "./deleteTeam";
import { imageType, MAX_LOGO_BYTES } from "./logo";

const safeNext = (next: string) => (/^\/(?!\/)/.test(next) && !next.includes("\\") ? next : "/");
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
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

export async function createTeam(form: FormData) {
  const user = await requireUser();
  const owned = await one<{ client_id: string }>("select client_id from client_owner where user_id = $1", [user.id]);
  // Someone with no team yet may start their own club. Otherwise only an Owner may add teams.
  const member = await one("select 1 from membership where user_id = $1 and status <> 'removed'", [user.id]);
  if (!owned && member) fail("/", "Only an Owner can create a team.");
  const name = field(form, "name"), tz = field(form, "time_zone"), season = field(form, "season");
  const start = field(form, "starts_on"), end = field(form, "ends_on");
  if (!name || !season || !start || !end || end < start || !isTimeZone(tz) || field(form, "sport") !== "hockey")
    fail("/teams/new", "Fill in every field. The season must end after it starts.");
  let clientId = owned?.client_id;
  if (!clientId) {
    clientId = (await one<{ id: string }>("insert into client (name) values ($1) returning id", [`${user.display_name}'s teams`]))!.id;
    await q("insert into client_owner values ($1,$2)", [clientId, user.id]);
  }
  const team = (await one<{ id: string }>("insert into team (client_id, name, time_zone, join_code) values ($1,$2,$3,$4) returning id",
    [clientId, name.slice(0, 80), tz, randomBytes(5).toString("hex")]))!;
  await q("insert into season (team_id, name, starts_on, ends_on) values ($1,$2,$3,$4)", [team.id, season.slice(0, 40), start, end]);
  redirect(`/t/${team.id}/settings?message=${encodeURIComponent("Team created. Invite people and add a schedule below, or skip for now.")}`);
}

export async function saveTeam(teamId: string, form: FormData) {
  await requireTeam(teamId, "team.manage");
  const name = field(form, "name"), tz = field(form, "time_zone");
  if (!name || !isTimeZone(tz)) fail(`/t/${teamId}/settings`, "Enter a name and a valid time zone.");
  await q("update team set name = $2, time_zone = $3 where id = $1", [teamId, name.slice(0, 80), tz]);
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

export async function saveVisibility(teamId: string, form: FormData) {
  await requireTeam(teamId, "team.manage");
  for (const s of STATS)
    await q(`insert into stat_visibility values ($1,$2,$3) on conflict (team_id, stat_key) do update set visible = excluded.visible`,
      [teamId, s.key, form.get(s.key) === "on"]);
  revalidatePath(`/t/${teamId}`, "layout");
  redirect(`/t/${teamId}/settings?message=${encodeURIComponent("Visible stats saved.")}`);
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
    const token = randomBytes(24).toString("base64url");
    await q("update invite set revoked_at = now() where team_id = $1 and email = $2 and used_at is null", [teamId, email]);
    await q("insert into invite (team_id, email, roles, token_hash, expires_at) values ($1,$2,$3,$4, now() + interval '14 days')",
      [teamId, email, roles, hash(token)]);
    links.push(`${email}|${token}`);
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
  await q(`insert into membership (team_id, user_id, roles, status) values ($1,$2,$3,'active')
           on conflict (team_id, user_id) do update set status = 'active',
             roles = array(select distinct unnest(case when membership.status = 'active' then membership.roles || excluded.roles else excluded.roles end))`,
    [invite.team_id, user.id, invite.roles]);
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
  const intent = field(form, "intent");
  const m = isUuid(membershipId)
    ? await one<{ id: string; roles: Role[] }>("select id, roles from membership where id = $1 and team_id = $2", [membershipId, teamId])
    : undefined;
  if (!m) fail(path, "Member not found.");
  if (intent === "remove") {
    await q("update membership set status = 'removed' where id = $1", [m.id]);
    await q("delete from membership_player where membership_id = $1", [m.id]);
  } else {
    const roles = grantable(form.getAll("role"), ctx.roles.includes("owner")).filter((r) => r !== "owner");
    if (!roles.length) fail(path, "Choose at least one role.");
    await q("update membership set roles = $2, status = 'active' where id = $1", [m.id, roles]);
    const playerId = field(form, "player_id");
    const relationship = roles.includes("parent") ? "parent" : "self";
    if (isUuid(playerId) && (await one("select 1 from player where id = $1 and team_id = $2", [playerId, teamId])))
      await q("insert into membership_player values ($1,$2,$3) on conflict do nothing", [m.id, playerId, relationship]);
    if (form.get("unlink")) await q("delete from membership_player where membership_id = $1", [m.id]);
  }
  revalidatePath(path);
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
