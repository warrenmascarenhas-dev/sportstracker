import { ChoosePasswordForm } from "@/features/account/forms";
import { linkOwner } from "@/features/account/server";
import { hashToken } from "@/features/teams/invites";
import { Shell } from "@/components/ui";

// Opening this page doesn't use up the link, because link previews open pages too. Saving does.
export default async function ChoosePassword({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await linkOwner(hashToken(token));
  return (
    <Shell title="Choose a password">
      {user ? <ChoosePasswordForm token={token} email={user.email} />
        : <p className="card">This link has expired or was already used. Ask for a new one.</p>}
    </Shell>
  );
}
