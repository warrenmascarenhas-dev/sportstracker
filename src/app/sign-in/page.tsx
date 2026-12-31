import { signIn } from "@/features/teams/actions";
import { Flash, Shell, type Search } from "@/components/ui";
import { q } from "@/lib/db";
import { isLocalRequest } from "@/lib/auth";

export default async function SignIn({ searchParams }: { searchParams: Search }) {
  const { next = "/", error } = await searchParams;
  if (!(await isLocalRequest())) return <Shell title="Sports Tracker"><p className="card">Test sign-in only works on this computer.</p></Shell>;
  const users = await q<{ email: string; display_name: string; role: string }>(
    `select u.email, u.display_name,
       coalesce((select 'owner' from client_owner c where c.user_id = u.id limit 1),
                (select array_to_string(roles, ', ') from membership m where m.user_id = u.id and status = 'active' limit 1), 'no team') as role
     from users u order by u.created_at limit 20`);
  return (
    <Shell title="Sports Tracker">
      <Flash error={error} />
      <p className="error">Local test sign-in: no password. Sample people and teams are made up.</p>
      <div className="card space-y-2">
        <h2>Sign in as</h2>
        {users.map((u) => (
          <form key={u.email} action={signIn}>
            <input type="hidden" name="email" value={u.email} />
            <input type="hidden" name="next" value={next} />
            <button className="btn w-full justify-between"><span>{u.display_name}</span><span className="muted capitalize">{u.role}</span></button>
          </form>
        ))}
      </div>
      <form action={signIn} className="card space-y-3">
        <h2>Someone new</h2>
        <input type="hidden" name="next" value={next} />
        <label className="label">Email<input className="input" type="email" name="email" required /></label>
        <label className="label">Name<input className="input" name="name" /></label>
        <button className="btn btn-primary w-full">Sign in</button>
      </form>
    </Shell>
  );
}
