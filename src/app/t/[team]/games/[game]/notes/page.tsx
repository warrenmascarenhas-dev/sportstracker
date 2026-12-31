import Link from "next/link";
import { notFound } from "next/navigation";
import { addNote, editNote } from "@/features/games/actions";
import { CloseButton } from "@/features/games/CloseButton";
import { loadEvents, loadGame } from "@/features/games/server";
import { requireTeam } from "@/lib/context";
import { q } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDateTime } from "@/lib/time";

export default async function Notes({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game: gameId } = await params;
  const ctx = await requireTeam(team, "game.notes");
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const notes = await q<{ id: string; body: string; author_id: string; author: string; created_at: Date }>(
    "select n.*, u.display_name as author from game_note n join users u on u.id = n.author_id where n.game_id = $1 order by n.created_at desc", [gameId]);
  const ended = game.stage === "ended";
  const closer = ended && can(ctx.roles, "game.lock");
  const incomplete = ended ? (await loadEvents(gameId)).filter((e) => e.type === "goal" && e.needsDetails).length : 0;
  return (
    <>
      <h1>Game notes: vs {game.opponent}</h1>
      <Link className="link" href={`/t/${team}/games/${gameId}`}>Game page</Link>
      <form action={addNote.bind(null, team, gameId)} className="card space-y-2">
        <label className="label">New note (no medical details)<textarea name="body" className="input min-h-24" required /></label>
        {closer && (
          <p className="muted">
            Submit and close saves your note, adds the stats to the roster and finishes the game.
            {incomplete > 0 && ` ${incomplete} goal(s) still need details.`}
          </p>
        )}
        {ended && !closer && <p className="muted">An Owner or Admin submits and closes the game.</p>}
        <div className="flex gap-2">
          <button className={`btn flex-1 ${closer ? "" : "btn-primary"}`} name="intent" value="note">Submit</button>
          {closer && <CloseButton />}
        </div>
      </form>
      {notes.map((n) => (
        <div key={n.id} className="card space-y-2">
          <p className="muted">{n.author} · {fmtDateTime(n.created_at, ctx.team.time_zone)}</p>
          <p className="whitespace-pre-wrap">{n.body}</p>
          {n.author_id === ctx.user.id && (
            <details>
              <summary className="link cursor-pointer">Edit</summary>
              <form action={editNote.bind(null, team, gameId, n.id)} className="space-y-2">
                <textarea name="body" defaultValue={n.body} aria-label="Note" className="input" />
                <button className="btn btn-small">Save</button>
              </form>
            </details>
          )}
        </div>
      ))}
    </>
  );
}
