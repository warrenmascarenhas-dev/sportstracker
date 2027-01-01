import { redirect } from "next/navigation";
import { joinedTeams } from "@/features/teams/server";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { Shell } from "@/components/ui";
import Link from "next/link";

export default async function Start() {
  const user = await requireUser();
  const owned = await q("select 1 from client_owner where user_id = $1", [user.id]);
  if (owned.length) redirect("/home");
  const { teams, waiting } = await joinedTeams(user.id);
  if (teams.length === 1) redirect(`/t/${teams[0].id}`);
  return (
    <Shell title="Your teams" userName={user.display_name}>
      {teams.map((t) => <Link key={t.id} href={`/t/${t.id}`} className="card block font-medium">{t.name}</Link>)}
      {waiting && <p className="card">Waiting for approval. An Owner or Admin needs to let you in.</p>}
      {!teams.length && !waiting && <p className="card">You aren't on a team yet. Ask for an invite. To create teams of your own, <Link className="link" href="/sign-up">enter a sign-up code</Link>.</p>}
    </Shell>
  );
}
