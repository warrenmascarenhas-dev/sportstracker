import Link from "next/link";
import { LiveLink, TeamNav } from "@/components/TeamNav";
import { BrandLogo } from "@/components/ui";
import { LogoUpload, TeamLogo } from "@/features/teams/TeamLogo";
import { teamContext } from "@/lib/context";
import { one } from "@/lib/db";
import { can } from "@/lib/permissions";

export default async function TeamLayout({ children, params }: { children: React.ReactNode; params: Promise<{ team: string }> }) {
  const { team } = await params;
  const ctx = await teamContext(team);
  const live = await one<{ id: string; name: string }>(
    "select g.id, o.name from game g join opponent o on o.id = g.opponent_id where g.team_id = $1 and g.stage = 'live' limit 1", [team]);
  const base = `/t/${team}`;
  const nav: [string, string][] = [["Home", base], ["Roster", `${base}/roster`], ["Calendar", `${base}/calendar`], ["Games", `${base}/games`]];
  if (can(ctx.roles, "team.manage")) nav.push(["Settings", `${base}/settings`]);
  return (
    <>
      <header className="topbar">
        <div className="mx-auto max-w-4xl px-4 pt-4 pb-4 sm:pb-0">
          <div className="flex items-center justify-between gap-4 sm:mb-4">
            <div className="flex min-w-0 items-center gap-3">
              {can(ctx.roles, "team.manage") ? <LogoUpload teamId={team} version={ctx.team.logo} />
                : ctx.team.logo && <TeamLogo teamId={team} version={ctx.team.logo} />}
              <Link href={ctx.roles.includes("owner") ? "/home" : "/"} className="text-xl font-bold tracking-tight">{ctx.team.name}</Link>
            </div>
            <Link className="text-right text-sm" href="/settings">
              <span className="block font-semibold">{ctx.user.display_name}</span>
              <span className="muted capitalize">{ctx.roles.join(", ")}</span>
            </Link>
          </div>
          <TeamNav base={base} items={nav} />
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-4 pt-5 pb-28 sm:pb-10">
        {live && <LiveLink href={`${base}/games/${live.id}`} opponent={live.name} />}
        <main className="space-y-4">{children}</main>
        <footer className="mt-10 flex justify-center"><BrandLogo className="h-6" /></footer>
      </div>
    </>
  );
}
