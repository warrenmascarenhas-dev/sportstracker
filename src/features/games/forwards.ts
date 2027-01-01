export const FORWARD_SPOTS = ["LW", "C", "RW"] as const;

/**
 * Puts a line saved without spots under LW, C and RW by each player's position.
 * Anyone whose position is already filled, or isn't a forward one, takes a free spot.
 */
export function arrangeForwards(line: string[], positionOf: (id: string) => string | null | undefined): string[] {
  const spots = FORWARD_SPOTS.map(() => "");
  const others = line.filter((id) => {
    const i = FORWARD_SPOTS.findIndex((spot) => spot === positionOf(id));
    if (i < 0 || spots[i]) return true;
    spots[i] = id;
    return false;
  });
  for (const id of others) spots[spots.indexOf("")] = id;
  return spots;
}
