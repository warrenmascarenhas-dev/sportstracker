import type { Milestone } from "@/sports/hockey/stats";

const WORDS = ["ONE", "TWO", "THREE", "FOUR", "FIVE"];
const word = (n: number) => WORDS[n - 1] ?? String(n);

export function endLabel(m: Pick<Milestone, "kind" | "period">) {
  if (m.kind === "game") return "END OF GAME";
  if (m.period <= 3) return `END OF PERIOD ${word(m.period)}`;
  return m.period === 4 ? "END OF OVERTIME" : `END OF OVERTIME ${word(m.period - 3)}`;
}

/**
 * Centres each label on its moment, kept inside min to max (pixels).
 * One that would touch an earlier label goes to the next row.
 */
export function placeLabels(labels: { x: number; width: number }[], min: number, max: number) {
  const rows: number[] = [];
  return labels.map(({ x, width }) => {
    const left = Math.max(min, Math.min(x - width / 2, max - width));
    const free = rows.findIndex((right) => left >= right + 4);
    const row = free < 0 ? rows.length : free;
    rows[row] = left + width;
    return { left, row };
  });
}
