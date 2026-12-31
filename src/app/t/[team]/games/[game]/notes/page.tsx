import { notFound } from "next/navigation";
import { addNote, editNote } from "@/features/games/actions";
import { loadGame } from "@/features/games/server";
import { requireTeam } from "@/lib/context";
import { q } from "@/lib/db";
import { fmtDateTime } from "@/lib/time";

export default async function Notes({ params }: { params: Promise<{ team: string; game: string }> }) {
  const { team, game: gameId } = await params;
  const ctx = await requireTeam(team, "game.notes");
  const game = await loadGame(gameId, team);
  if (!game) notFound();
  const notes = await q<{ id: string; body: string; author_id: string; author: string; created_at: Date }>(
    "select n.*, u.display_name as author from game_note n join users u on u.id = n.author_id where n.game_id = $1 order by n.created_at desc", [gameId]);
  return (
    <>
      <h1>Game notes: vs {game.opponent}</h1>
      <form action={addNote.bind(null, team, gameId)} className="card space-y-2">
        <label className="label">New note (no medical details)<textarea name="body" className="input min-h-24" required /></label>
        <button className="btn btn-primary w-full">Submit</button>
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
