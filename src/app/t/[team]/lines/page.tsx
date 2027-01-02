import Link from "next/link";
import { type Search } from "@/components/ui";
import { rosterPlayers } from "@/features/games/server";
import { lineTotals } from "@/features/stats";
import { requireTeam } from "@/lib/context";
import type { Strength } from "@/sports/hockey/stats";

export default async function Lines({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const { strength } = await searchParams;
  const ctx = await requireTeam(team, "game.dashboard");
  const filter = ["full", "powerplay", "shorthanded"].includes(strength ?? "") ? (strength as Strength) : undefined;
  const units = await lineTotals(ctx.season.id, filter);
  const names = new Map((await rosterPlayers(ctx.season.id)).map((p) => [p.id, p.name]));
  return (
    <>
      <h1>Line stats</h1>
      <div className="flex flex-wrap gap-2">
        {[["", "All"], ["full", "Full strength"], ["powerplay", "Powerplay"], ["shorthanded", "Short handed"]].map(([v, label]) => (
          <Link key={v} href={v ? `?strength=${v}` : "?"} className={`btn btn-small flex-1 ${(filter ?? "") === v ? "btn-primary" : ""}`}>{label}</Link>
        ))}
      </div>
      {(["line", "pair"] as const).map((kind) => (
        <div key={kind} className="card overflow-x-auto">
          <h2>{kind === "line" ? "Forward lines" : "Defense pairs"}</h2>
          <table className="table">
            <thead><tr><th>Players</th><th>GF</th><th>GA</th><th>+/−</th></tr></thead>
            <tbody>
              {units.filter((u) => u.kind === kind).map((u) => (
                <tr key={u.players.join()}>
                  <td className="whitespace-normal">{u.players.map((id) => names.get(id)).join(", ")}</td>
                  <td>{u.goalsFor}</td><td>{u.goalsAgainst}</td><td>{u.goalsFor - u.goalsAgainst}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
