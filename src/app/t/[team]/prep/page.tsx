import { gamePrep } from "@/features/games/prep";
import { Prep } from "@/features/games/PrepCard";
import { teamContext } from "@/lib/context";

export default async function PrepPage({ params }: { params: Promise<{ team: string }> }) {
  const { team } = await params;
  const ctx = await teamContext(team);
  const prep = await gamePrep(ctx);
  return prep ? <Prep prep={prep} base={`/t/${team}`} tz={ctx.team.time_zone} /> : <p className="card">No upcoming game to prepare for.</p>;
}
