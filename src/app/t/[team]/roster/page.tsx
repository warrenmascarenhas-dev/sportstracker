import Link from "next/link";
import { Flash, OwnStatsNote, type Search } from "@/components/ui";
import { rosterPlayers } from "@/features/games/server";
import { addPlayer } from "@/features/roster/actions";
import { PlayerFields } from "@/features/roster/PlayerFields";
import { RosterImport } from "@/features/roster/RosterImport";
import { importedPlayers, rosterRows, statsImportInfo } from "@/features/roster/server";
import { RosterTable } from "@/features/roster/RosterTable";
import { StatsImport } from "@/features/roster/StatsImport";
import { teamContext } from "@/lib/context";
import { can } from "@/lib/permissions";

export default async function Roster({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const search = await searchParams;
  const ctx = await teamContext(team);
  const [rows, imported] = await Promise.all([rosterRows(ctx), importedPlayers(ctx.season.id)]);
  const edit = can(ctx.roles, "roster.edit");
  const info = edit ? await statsImportInfo(ctx.season.id) : undefined;
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>Roster</h1>
        {can(ctx.roles, "game.dashboard") && <Link className="link" href={`/t/${team}/lines`}>Line stats</Link>}
      </div>
      <p className="muted">{ctx.season.name} season. {imported.length ? "Totals include locked games and imported stats." : "Totals include locked games only."}</p>
      <Flash error={search.error} message={search.message} />
      {ctx.ownStatsOnly && <OwnStatsNote linked={ctx.playerIds.length > 0} />}
      <RosterTable rows={rows} columns={[...ctx.visible]} base={`/t/${team}`} />
      {info && (
        <>
          <details className="card">
            <summary className="cursor-pointer font-medium">Add a player</summary>
            <form action={addPlayer.bind(null, team)} className="mt-3 space-y-3">
              <PlayerFields />
              <button className="btn btn-primary w-full">Add player</button>
            </form>
          </details>
          <RosterImport teamId={team} existing={(await rosterPlayers(ctx.season.id)).map((p) => p.name.toLowerCase())} trackedGames={info.trackedGames} />
          <StatsImport teamId={team} season={ctx.season.name} imported={imported.length} {...info} />
        </>
      )}
    </>
  );
}
