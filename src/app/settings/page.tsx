import Link from "next/link";
import { signOut } from "@/features/account/actions";
import { ChangePasswordForm } from "@/features/account/forms";
import { deleteTeam, saveMySettings } from "@/features/teams/actions";
import { menuTeam } from "@/features/teams/server";
import { TeamNav } from "@/components/TeamNav";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";

export default async function MySettings({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/settings");
  const { error, message, team } = await searchParams;
  const menu = await menuTeam(user, team);
  const teams = await q<{ id: string; name: string; archived_at: Date | null }>(
    "select t.id, t.name, t.archived_at from team t join client_owner c on c.client_id = t.client_id where c.user_id = $1 order by t.name", [user.id]);
  return (
    <Shell title="My settings" nav={menu && <TeamNav teamId={menu.team.id} settings={can(menu.roles, "team.manage")} />}>
      <Flash error={error} message={message} />
      <form action={saveMySettings} className="card space-y-3">
        {menu && <input type="hidden" name="team" value={menu.team.id} />}
        <p className="muted">{user.email}</p>
        <label className="label">Name<input className="input" name="display_name" defaultValue={user.display_name} /></label>
        <h2>Notifications</h2>
        {([["notify_practice", "Practice"], ["notify_game", "Game"], ["notify_events", "Events"]] as const).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2"><input type="checkbox" name={key} defaultChecked={user[key]} />{label}</label>
        ))}
        <p className="muted">Your choices are saved, but these notifications aren't sent yet.</p>
        <button className="btn btn-primary w-full">Save</button>
      </form>
      <ChangePasswordForm email={user.email} />
      {teams.length > 0 && (
        <section className="card space-y-3">
          <h2>Delete a team</h2>
          <p className="muted">This removes the team's roster, schedule, games, stats, notes, logo and invites for good. It can't be undone. People keep their accounts. To hide a team but keep its history, archive it in the team's settings instead.</p>
          {teams.map((t) => (
            <details key={t.id} className="border-t border-line pt-3">
              <summary className="cursor-pointer font-medium">{t.name}{t.archived_at && <span className="badge ml-2">Archived</span>}</summary>
              <form action={deleteTeam.bind(null, t.id)} className="space-y-2 pt-3">
                <label className="label">Type <b>{t.name}</b> to confirm<input name="confirm" className="input" autoComplete="off" required /></label>
                <button className="btn btn-danger w-full">Delete this team permanently</button>
              </form>
            </details>
          ))}
        </section>
      )}
      <Link href="/" className="btn w-full">Back to teams</Link>
      <form action={signOut}><button className="btn w-full">Sign out</button></form>
    </Shell>
  );
}
