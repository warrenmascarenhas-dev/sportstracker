import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { Shell } from "@/components/ui";
import Link from "next/link";

export default async function Start() {
  const user = await requireUser();
  const owned = await q("select 1 from client_owner where user_id = $1", [user.id]);
  if (owned.length) redirect("/home");
  const teams = await q<{ id: string; name: string }>(
    `select t.id, t.name from membership m join team t on t.id = m.team_id
     where m.user_id = $1 and m.status = 'active' and t.archived_at is null order by t.name`, [user.id]);
  if (teams.length === 1) redirect(`/t/${teams[0].id}`);
  const pending = await q("select 1 from membership where user_id = $1 and status = 'pending'", [user.id]);
  return (
    <Shell title="Your teams" userName={user.display_name}>
      {teams.map((t) => <Link key={t.id} href={`/t/${t.id}`} className="card block font-medium">{t.name}</Link>)}
      {pending.length > 0 && <p className="card">Waiting for approval. An Owner or Admin needs to let you in.</p>}
      {!teams.length && !pending.length && <p className="card">You aren't on a team yet. Ask for an invite, or <Link className="link" href="/teams/new">create a team</Link>.</p>}
    </Shell>
  );
}
