import { createHash } from "node:crypto";
import Link from "next/link";
import { acceptInvite, requestJoin } from "@/features/teams/actions";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";

export default async function Join({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Search }) {
  const { code } = await params;
  const { error, sent } = await searchParams;
  const user = await requireUser(`/join/${code}`);
  const invite = await one<{ name: string; email: string; roles: string[] }>(
    `select t.name, i.email, i.roles from invite i join team t on t.id = i.team_id
     where i.token_hash = $1 and i.used_at is null and i.revoked_at is null and i.expires_at > now()`,
    [createHash("sha256").update(code).digest("hex")]);
  const team = invite ? undefined : await one("select 1 from team where join_code = $1 and archived_at is null", [code]);
  return (
    <Shell title="Join a team" userName={user.display_name}>
      <Flash error={error} />
      {sent ? (
        <p className="card">Waiting for approval. You'll see the team once an Owner or Admin lets you in.</p>
      ) : invite ? (
        invite.email === user.email ? (
          <form action={acceptInvite.bind(null, code)} className="card space-y-3">
            <p>You're invited to <b>{invite.name}</b> as {invite.roles.join(", ")}.</p>
            <button className="btn btn-primary w-full">Accept</button>
          </form>
        ) : (
          <p className="card">This invite is for a different email address. <Link className="link" href={`/sign-in?next=/join/${code}`}>Sign in with that address</Link>.</p>
        )
      ) : team ? (
        <form action={requestJoin.bind(null, code)} className="card space-y-3">
          <label className="label">I am a
            <select name="role" className="input"><option value="parent">Parent</option><option value="player">Player</option><option value="contributor">Contributor (stat tracker)</option></select>
          </label>
          <label className="label">Player's name (yours, or your child's)<input name="player_name" className="input" /></label>
          <button className="btn btn-primary w-full">Ask to join</button>
        </form>
      ) : (
        <p className="card">This invite or code is no longer valid.</p>
      )}
    </Shell>
  );
}
