/** Small CSV reader that handles quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export const FIELDS = [
  ["first_name", "First name", /first|given/i],
  ["last_name", "Last name", /last|sur|family/i],
  ["jersey_number", "Number", /num|#|jersey|no\.?$/i],
  ["position", "Position", /pos/i],
  ["shoots", "Shoots/catches", /shoot|catch|hand|l\/?r/i],
] as const;

export function toPlayer(get: (field: string) => string) {
  const number = get("jersey_number").replace("#", "").trim();
  const pos = get("position").trim().toUpperCase();
  const names: Record<string, string> = { CENTER: "C", CENTRE: "C", "LEFT WING": "LW", "RIGHT WING": "RW", DEFENSE: "D", DEFENCE: "D", GOALIE: "G" };
  const hand = get("shoots").trim().toUpperCase()[0];
  return {
    first_name: get("first_name").trim(),
    last_name: get("last_name").trim(),
    jersey_number: /^\d{1,2}$/.test(number) ? Number(number) : null,
    position: (["C", "LW", "RW", "D", "G"].includes(pos) ? pos : (names[pos] ?? "")) as "C",
    shoots: (hand === "L" || hand === "R" ? hand : null) as "L" | "R" | null,
  };
}
