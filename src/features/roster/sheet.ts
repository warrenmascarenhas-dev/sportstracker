// Reads a roster spreadsheet in the browser: which column is what, the players, and the email addresses.
import { FIELDS, parseCsv, toPlayer } from "./csv";

export type Columns = Record<string, number>;
export type SheetPlayer = ReturnType<typeof toPlayer>;
export type InviteRole = "parent" | "player";
export interface EmailColumn { column: number; header: string; role: InviteRole }

const EMAIL_HEADER = /e-?mail/i;

/** The first sheet of an .xlsx file, or a CSV file, as rows of text. */
export async function readTable(file: File): Promise<string[][]> {
  if (!/\.xlsx$/i.test(file.name)) return parseCsv(await file.text());
  const { readSheet } = await import("read-excel-file/browser");
  return (await readSheet(file)).map((r) => r.map((c) => String(c ?? "")));
}

export const matchColumns = (header: string[]): Columns =>
  Object.fromEntries(FIELDS.map(([key, , match]) => [key, header.findIndex((h) => !EMAIL_HEADER.test(h) && match.test(h.trim()))]));

export const playersIn = (table: string[][], columns: Columns) =>
  table.slice(1).map((r) => toPlayer((f) => r[columns[f] ?? -1] ?? ""));

export function rowProblem(p: SheetPlayer, all: SheetPlayer[]) {
  if (!p.first_name || !p.last_name) return "Missing name";
  if (!p.position) return "Missing position";
  if (p.jersey_number != null && all.filter((x) => x.jersey_number === p.jersey_number).length > 1) return "Duplicate number";
  return "";
}

/** Columns headed "email". A parent's unless the heading says it's the player's. */
export const emailColumns = (header: string[]): EmailColumn[] =>
  header.flatMap((h, column) => EMAIL_HEADER.test(h)
    ? [{ column, header: h.trim(), role: /player|athlete/i.test(h) && !/parent|guardian/i.test(h) ? "player" as const : "parent" as const }]
    : []);

/** One cell may hold several addresses. */
export const emailsIn = (cell: string) =>
  [...new Set(cell.split(/[\s,;<>()"]+/).map((e) => e.toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))];
