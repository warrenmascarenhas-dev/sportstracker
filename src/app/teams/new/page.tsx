import { NewTeamForm } from "@/features/teams/NewTeamForm";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function NewTeam({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/teams/new");
  const { error } = await searchParams;
  return (
    <Shell title="Create a team" userName={user.display_name}>
      <Flash error={error} />
      <NewTeamForm timeZones={Intl.supportedValuesOf("timeZone")} year={new Date().getFullYear()} />
    </Shell>
  );
}
