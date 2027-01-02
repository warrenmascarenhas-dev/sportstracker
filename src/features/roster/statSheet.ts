// Reads a stats spreadsheet: which column is what, whose row it is, and the numbers. Runs in the browser.
import { FIELDS } from "./csv";

export const ROW_FIELDS = [
  ["name", "Player name", /^(player|name|(player|full)'?s? ?name)$/i],
  ...FIELDS.filter(([key]) => key === "first_name" || key === "last_name" || key === "jersey_number"),
] as const;

export const STAT_FIELDS = [
  ["games", "Games played", /^(gp|games?( played)?)$/i],
  ["goals", "Goals", /^(g|goals?)$/i],
  ["assists", "Assists", /^(a|assists?)$/i],
  ["plusMinus", "Plus/Minus", /^(\+\s*\/?\s*[-−–]|plus\s*\/?\s*minus)$/i],
  ["plus", "Plus", /^(\+|plus)$/i],
  ["minus", "Minus", /^([-−–]|minus)$/i],
  ["fow", "Faceoffs won", /^(fow|face-?offs? (won|wins?))$/i],
  ["fol", "Faceoffs lost", /^(fol|face-?offs? (lost|loss(es)?))$/i],
  ["shotsAgainst", "Shots against", /^(sa|shots? against)$/i],
  ["saves", "Saves", /^(svs?|saves?)$/i],
  ["goalsAgainst", "Goals against", /^(ga|goals? against)$/i],
] as const;

/** What is stored. `extraPlusMinus` is a plus/minus whose plus and minus aren't known. */
export const STORED = ["games", "goals", "assists", "plus", "minus", "extraPlusMinus", "fow", "fol", "shotsAgainst", "goalsAgainst"] as const;
export type ImportedStats = Partial<Record<(typeof STORED)[number], number>>;
export interface StatPlayer { id: string; name: string; number: number | null; names: string[] }
export type StatColumns = Record<string, number>;

export const matchStatColumns = (header: string[]): StatColumns =>
  Object.fromEntries([...ROW_FIELDS, ...STAT_FIELDS].map(([key, , match]) => [key, header.findIndex((h) => match.test(h.trim()))]));

/** A whole number, 0 for an empty cell, or NaN. */
function count(cell: string) {
  const text = cell.trim().replace(/[−–]/g, "-");
  if (text === "" || text === "-") return 0;
  return /^[+-]?\d+$/.test(text) ? Number(text) : NaN;
}

/** Half of a pair would make a wrong percentage or plus/minus, so it's left out. */
export function leftOut(columns: StatColumns): string[] {
  const has = (key: string) => columns[key] >= 0;
  const notes: string[] = [];
  if (has("plus") !== has("minus")) notes.push("Plus and Minus are only imported together.");
  if (has("fow") !== has("fol")) notes.push("Faceoffs won and lost are only imported together.");
  if (has("goalsAgainst") !== (has("shotsAgainst") || has("saves"))) notes.push("Goals against is only imported together with Shots against or Saves.");
  return notes;
}

function toStats(get: (key: string) => number, has: (key: string) => boolean): ImportedStats {
  const out: ImportedStats = {};
  for (const key of ["games", "goals", "assists"] as const) if (has(key)) out[key] = get(key);
  if (has("plus") && has("minus")) Object.assign(out, { plus: get("plus"), minus: get("minus"), extraPlusMinus: 0 });
  else if (has("plusMinus")) Object.assign(out, { plus: 0, minus: 0, extraPlusMinus: get("plusMinus") });
  if (has("fow") && has("fol")) Object.assign(out, { fow: get("fow"), fol: get("fol") });
  if (has("goalsAgainst") && (has("shotsAgainst") || has("saves"))) {
    const goalsAgainst = get("goalsAgainst");
    Object.assign(out, { goalsAgainst, shotsAgainst: has("shotsAgainst") ? get("shotsAgainst") : get("saves") + goalsAgainst });
  }
  return out;
}

/** Checked in the browser for the review screen, and again on the server. */
export function statProblem(stats: ImportedStats) {
  for (const key of STORED) {
    const n = stats[key];
    if (n !== undefined && (!Number.isInteger(n) || Math.abs(n) > 9999 || (n < 0 && key !== "extraPlusMinus"))) return "Not a whole number";
  }
  if ((stats.goalsAgainst ?? 0) > (stats.shotsAgainst ?? 0)) return "More goals than shots against";
  return "";
}

const plain = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();

/** The player a row is about, or "" if that isn't certain. A number alone counts only when the row has no name. */
function findPlayer(name: string, number: string, players: StatPlayer[]) {
  const sameNumber = (p: StatPlayer) => p.number !== null && String(p.number) === number;
  const found = name ? players.filter((p) => p.names.some((n) => plain(n) === plain(name))) : players.filter(sameNumber);
  const one = found.length > 1 ? found.filter(sameNumber) : found;
  return one.length === 1 ? one[0].id : "";
}

export function readStats(table: string[][], columns: StatColumns, players: StatPlayer[]) {
  const has = (key: string) => columns[key] >= 0;
  return table.slice(1).map((cells) => {
    const text = (key: string) => (cells[columns[key] ?? -1] ?? "").trim();
    const split = `${text("first_name")} ${text("last_name")}`.trim();
    const name = split || text("name").replace(/^([^,]+),\s*(.+)$/, "$2 $1");
    const number = text("jersey_number").replace("#", "").trim();
    return { label: name || (number ? `#${number}` : "No name"), playerId: findPlayer(name, number, players), stats: toStats((key) => count(text(key)), has) };
  });
}
