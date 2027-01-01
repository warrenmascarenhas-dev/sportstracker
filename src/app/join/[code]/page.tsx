import Link from "next/link";
import { signOut } from "@/features/account/actions";
import { JoinFields, JoinForm } from "@/features/account/forms";
import { acceptInvite, requestJoin } from "@/features/teams/actions";
import { findInvite, findJoinTeam } from "@/features/teams/invites";
import { Flash, Shell, type Search } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { one } from "@/lib/db";

export default async function Join({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Search }) {
  const { code } = await params;
  const { error, sent } = await searchParams;
  const user = await getUser();
  const invite = await findInvite(code);
  const team = invite ? undefined : await findJoinTeam(code);
  const invited = invite && <p>You're invited to <b>{invite.name}</b> as {invite.roles.join(", ")}.</p>;

  let body: React.ReactNode;
  if (user && sent) body = <p className="card">Waiting for approval. You'll see the team once an Owner or Admin lets you in.</p>;
  else if (!invite && !team) body = <p className="card">This invite or code is no longer valid.</p>;
  else if (invite && !user) body = (await one("select 1 from users where email = $1", [invite.email])) ? (
    <div className="card space-y-3">
      {invited}
      <p>{invite.email} already has an account.</p>
      <Link className="btn btn-primary w-full" href={`/sign-in?next=${encodeURIComponent(`/join/${code}`)}`}>Sign in to accept</Link>
    </div>
  ) : <><div className="card">{invited}</div><JoinForm code={code} invitedEmail={invite.email} /></>;
  else if (invite) body = invite.email === user!.email ? (
    <form action={acceptInvite.bind(null, code)} className="card space-y-3">
      {invited}
      <button className="btn btn-primary w-full">Accept</button>
    </form>
  ) : (
    <form action={signOut} className="card space-y-3">
      <p>This invite is for a different email address. You're signed in as {user!.email}.</p>
      <input type="hidden" name="next" value={`/join/${code}`} />
      <button className="btn w-full">Sign out and use the invited address</button>
    </form>
  );
  else if (!user) body = <><p className="card">An Owner or Admin of the team approves you before you can see it.</p><JoinForm code={code} /></>;
  else body = (
    <form action={requestJoin.bind(null, code)} className="card space-y-3">
      <JoinFields />
      <button className="btn btn-primary w-full">Ask to join</button>
    </form>
  );
  return <Shell title="Join a team" userName={user?.display_name}><Flash error={error} />{body}</Shell>;
}
