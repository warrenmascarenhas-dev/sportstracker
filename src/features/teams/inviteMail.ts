import { inTransaction } from "@/lib/db";
import { escapeHtml, mailReady, sendMail, siteUrl, type Message } from "@/lib/mail";
import type { Role } from "@/lib/permissions";

/** In any 24 hours. They stop the app being used to send junk. */
export const CLUB_LIMIT = 100, ADDRESS_LIMIT = 3;

export interface NewInvite { id: string; email: string; roles: Role[]; token: string }

const roleText = (roles: Role[]) => {
  const names = roles.map((r) => `${/^[aeiou]/.test(r) ? "an" : "a"} ${r}`);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
};

/** Leaves out players' names: many are children, and the address may have been typed wrong. */
export function inviteMessage(teamName: string, invite: NewInvite): Message {
  const team = teamName.replace(/\s+/g, " ").trim();
  const link = `${siteUrl()}/join/${invite.token}`;
  const hello = `You're invited to join ${team} on SportNexIQ as ${roleText(invite.roles)}.`;
  const how = `The link works once, for ${invite.email} only, and expires in 14 days.`;
  const unexpected = "Not expecting this? You can ignore it. Replies to this email aren't read, so contact the team with any questions.";
  return {
    to: invite.email,
    subject: `Join ${team} on SportNexIQ`,
    text: `${hello}\n\nOpen this link to join:\n${link}\n\n${how}\n\n${unexpected}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;max-width:520px">
<p>${escapeHtml(hello)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d28d9;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Join the team</a></p>
<p>If the button doesn't work, open this link:<br><a href="${escapeHtml(link)}" style="word-break:break-all">${escapeHtml(link)}</a></p>
<p>${escapeHtml(how)}</p>
<p style="color:#666666;font-size:14px">${escapeHtml(unexpected)}</p>
</div>`,
  };
}

/** Emails the invites it can. Returns the ids that were sent, and whether a daily limit held any back. */
export async function emailInvites(teamId: string, invites: NewInvite[]): Promise<{ sent: Set<string>; limited: boolean }> {
  if (!mailReady() || !invites.length) return { sent: new Set(), limited: false };
  // Counted and marked together, with the club locked, so sending twice at once can't pass the limit.
  const { name, allowed } = await inTransaction(async (tx) => {
    const team = (await tx.query<{ name: string; client_id: string }>("select name, client_id from team where id = $1", [teamId])).rows[0];
    await tx.query("select 1 from client where id = $1 for update", [team.client_id]);
    const recent = (await tx.query<{ email: string; n: number }>(
      `select i.email, count(*)::int as n from invite i join team t on t.id = i.team_id
       where t.client_id = $1 and i.emailed_at > now() - interval '1 day' group by i.email`, [team.client_id])).rows;
    const toAddress = new Map(recent.map((r) => [r.email, r.n]));
    const left = CLUB_LIMIT - recent.reduce((sum, r) => sum + r.n, 0);
    const allowed = invites.filter((i) => (toAddress.get(i.email) ?? 0) < ADDRESS_LIMIT).slice(0, Math.max(0, left));
    await tx.query("update invite set emailed_at = now() where id = any($1::uuid[])", [allowed.map((i) => i.id)]);
    return { name: team.name, allowed };
  });
  const results = await sendMail(allowed.map((i) => inviteMessage(name, i)));
  const failed = allowed.filter((_, n) => !results[n]).map((i) => i.id);
  if (failed.length) await inTransaction((tx) => tx.query("update invite set emailed_at = null where id = any($1::uuid[])", [failed]));
  return { sent: new Set(allowed.filter((_, n) => results[n]).map((i) => i.id)), limited: allowed.length < invites.length };
}
