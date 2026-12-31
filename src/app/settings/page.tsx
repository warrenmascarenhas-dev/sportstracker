import Link from "next/link";
import { saveMySettings, signOut } from "@/features/teams/actions";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function MySettings({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/settings");
  const { message } = await searchParams;
  return (
    <Shell title="My settings">
      <Flash message={message} />
      <form action={saveMySettings} className="card space-y-3">
        <p className="muted">{user.email}</p>
        <label className="label">Name<input className="input" name="display_name" defaultValue={user.display_name} /></label>
        <h2>Notifications</h2>
        {([["notify_practice", "Practice"], ["notify_game", "Game"], ["notify_events", "Events"]] as const).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2"><input type="checkbox" name={key} defaultChecked={user[key]} />{label}</label>
        ))}
        <p className="muted">Your choices are saved, but this local version doesn't send email or push notifications.</p>
        <button className="btn btn-primary w-full">Save</button>
      </form>
      <Link href="/" className="btn w-full">Back to teams</Link>
      <form action={signOut}><button className="btn w-full">Sign out</button></form>
    </Shell>
  );
}
