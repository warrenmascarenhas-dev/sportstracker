/** Warns that stats in a file are added to what was tracked here. */
export function TrackedGamesNote({ games }: { games: number }) {
  if (!games) return null;
  return (
    <p className="notice">
      {games === 1 ? "1 game is" : `${games} games are`} already counted from live tracking this season. Leave {games === 1 ? "it" : "them"} out
      of the file, or those stats count twice.
    </p>
  );
}
