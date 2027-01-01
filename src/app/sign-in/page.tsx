import Link from "next/link";
import { signInAsSample } from "@/features/account/actions";
import { SignInForm } from "@/features/account/forms";
import { Shell, type Search } from "@/components/ui";
import { testSignInAllowed } from "@/lib/auth";
import { q } from "@/lib/db";

export default async function SignIn({ searchParams }: { searchParams: Search }) {
  const { next = "/" } = await searchParams;
  return (
    <Shell>
      <SignInForm next={next} />
      <Link className="btn w-full" href="/sign-up">I have a sign-up code</Link>
      {(await testSignInAllowed()) && <SamplePeople next={next} />}
    </Shell>
  );
}

async function SamplePeople({ next }: { next: string }) {
  const users = await q<{ email: string; display_name: string; role: string }>(
    `select u.email, u.display_name,
       coalesce((select 'owner' from client_owner c where c.user_id = u.id limit 1),
                (select array_to_string(roles, ', ') from membership m where m.user_id = u.id and status = 'active' limit 1), 'no team') as role
     from users u order by u.created_at limit 20`);
  return (
    <div className="card space-y-2">
      <h2>Or try it as</h2>
      <p className="muted">Only on this computer, and only with the local database. No password needed.</p>
      {users.map((u) => (
        <form key={u.email} action={signInAsSample}>
          <input type="hidden" name="email" value={u.email} />
          <input type="hidden" name="next" value={next} />
          <button className="btn w-full justify-between"><span>{u.display_name}</span><span className="muted capitalize">{u.role}</span></button>
        </form>
      ))}
    </div>
  );
}
