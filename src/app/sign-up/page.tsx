import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/features/account/forms";
import { Shell } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { one } from "@/lib/db";

export default async function SignUp() {
  const user = await getUser();
  if (user && (await one("select 1 from client_owner where user_id = $1", [user.id]))) redirect("/home");
  return (
    <Shell title={user ? "Start your own club" : "Sign up as an owner"} userName={user?.display_name}>
      <SignUpForm signedIn={!!user} />
      {!user && <Link className="link" href="/sign-in?next=/sign-up">I already have an account</Link>}
    </Shell>
  );
}
