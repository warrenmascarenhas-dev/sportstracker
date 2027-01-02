import { NewTeamForm } from "@/features/teams/NewTeamForm";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { mailReady } from "@/lib/mail";
import { redirect } from "next/navigation";

export default async function NewTeam({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/teams/new");
  if (!(await one("select 1 from client_owner where user_id = $1", [user.id]))) redirect("/");
  const { error } = await searchParams;
  return (
    <Shell title="Create a team" userName={user.display_name}>
      <Flash error={error} />
      <NewTeamForm timeZones={Intl.supportedValuesOf("timeZone")} year={new Date().getFullYear()} mail={mailReady()} />
    </Shell>
  );
}
