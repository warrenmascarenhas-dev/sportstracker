import Link from "next/link";
import { redirect } from "next/navigation";
import { Flash, Shell, type Search } from "@/components/ui";
import { joinedTeams } from "@/features/teams/server";
import { TeamLogo } from "@/features/teams/TeamLogo";
import { playedGames, record, recordText } from "@/features/stats";
import { requireUser } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { fmtDateTime } from "@/lib/time";

export default async function ClientHome({ searchParams }: { searchParams: Search }) {
  const user = await requireUser("/home");
  const { error } = await searchParams;
  const teams = await q<{ id: string; name: string; sport: string; time_zone: string; logo: string | null }>(
    `select t.*, l.version as logo from team t join client_owner c on c.client_id = t.client_id left join team_logo l on l.team_id = t.id
     where c.user_id = $1 and t.archived_at is null order by t.name`, [user.id]);
  const owner = await one("select 1 from client_owner where user_id = $1", [user.id]);
  if (!owner) redirect("/");
  const cards = await Promise.all(teams.map(async (t) => {
    const season = await one<{ id: string }>("select id from season where team_id = $1 order by (current_date between starts_on and ends_on) desc, starts_on desc limit 1", [t.id]);
    const next = await one<{ title: string; starts_at: Date }>("select title, starts_at from event where team_id = $1 and status = 'scheduled' and ends_at > now() order by starts_at limit 1", [t.id]);
    return { ...t, next, record: recordText(record(await playedGames(season!.id))) };
  }));
  const joined = await joinedTeams(user.id);
  return (
    <Shell title="Client home" userName={user.display_name}>
      <Flash error={error} />
      {cards.map((t) => (
        <div key={t.id} className="card space-y-2">
          <h2 className="flex items-center gap-3 text-xl">{t.logo && <TeamLogo teamId={t.id} version={t.logo} />}<Link href={`/t/${t.id}`} className="link">{t.name}</Link></h2>
          <p className="muted capitalize">{t.sport} · Record {t.record}</p>
          {t.next && <p>Next: {t.next.title}, {fmtDateTime(t.next.starts_at, t.time_zone)}</p>}
          <Link href={`/t/${t.id}/settings#stats`} className="btn btn-small">Manage team stats</Link>
        </div>
      ))}
      <Link href="/teams/new" className="btn btn-primary w-full">Create a new team</Link>
      {joined.teams.length > 0 && <h2>Other teams you're on</h2>}
      {joined.teams.map((t) => <Link key={t.id} href={`/t/${t.id}`} className="card block font-medium">{t.name}</Link>)}
      {joined.waiting && <p className="card">Waiting for approval to join another team. An Owner or Admin needs to let you in.</p>}
    </Shell>
  );
}
