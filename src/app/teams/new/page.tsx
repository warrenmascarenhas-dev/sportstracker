import { createTeam } from "@/features/teams/actions";
import { Flash, Shell, type Search } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function NewTeam({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/teams/new");
  const { error } = await searchParams;
  const year = new Date().getFullYear();
  return (
    <Shell title="Create a team" userName={user.display_name}>
      <Flash error={error} />
      <form action={createTeam} className="card space-y-3">
        <label className="label">Sport
          <select name="sport" className="input" defaultValue="hockey">
            <option value="hockey">Hockey</option>
            <option disabled>Baseball (coming soon)</option>
            <option disabled>Soccer (coming soon)</option>
            <option disabled>Basketball (coming soon)</option>
          </select>
        </label>
        <label className="label">Team name<input name="name" className="input" required maxLength={80} /></label>
        <label className="label">Time zone
          <select name="time_zone" className="input" defaultValue="America/Toronto">
            {Intl.supportedValuesOf("timeZone").map((z) => <option key={z}>{z}</option>)}
          </select>
        </label>
        <label className="label">Season name<input name="season" className="input" required defaultValue={`${year}–${(year + 1) % 100}`} /></label>
        <label className="label">Season starts<input type="date" name="starts_on" className="input" required defaultValue={`${year}-08-01`} /></label>
        <label className="label">Season ends<input type="date" name="ends_on" className="input" required defaultValue={`${year + 1}-05-31`} /></label>
        <button className="btn btn-primary w-full">Create team</button>
      </form>
    </Shell>
  );
}
