import Link from "next/link";
import { teamContext } from "@/lib/context";
import { one } from "@/lib/db";
import { can } from "@/lib/permissions";

export default async function TeamLayout({ children, params }: { children: React.ReactNode; params: Promise<{ team: string }> }) {
  const { team } = await params;
  const ctx = await teamContext(team);
  const live = await one<{ id: string; name: string }>(
    "select g.id, o.name from game g join opponent o on o.id = g.opponent_id where g.team_id = $1 and g.stage = 'live' limit 1", [team]);
  const base = `/t/${team}`;
  const nav = [["Home", base], ["Roster", `${base}/roster`], ["Calendar", `${base}/calendar`], ["Games", `${base}/games`]];
  if (can(ctx.roles, "team.manage")) nav.push(["Settings", `${base}/settings`]);
  return (
    <div className="mx-auto max-w-3xl p-4 pb-24 sm:pb-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <Link href={ctx.roles.includes("owner") ? "/home" : "/"} className="font-semibold">{ctx.team.name}</Link>
        <Link className="link text-sm" href="/settings">{ctx.user.display_name} ({ctx.roles.join(", ")})</Link>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-card sm:static sm:mb-4 sm:rounded-xl sm:border">
        {nav.map(([label, href]) => <Link key={href} href={href} className="flex-1 py-4 text-center text-sm font-medium sm:py-2">{label}</Link>)}
      </nav>
      {live && <Link href={`${base}/games/${live.id}`} className="btn btn-primary mb-4 w-full">Live now: vs {live.name}</Link>}
      <main className="space-y-4">{children}</main>
    </div>
  );
}
