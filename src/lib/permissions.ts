// Mirrors docs/product/permissions.md. No database or screen code here.
export const ROLES = ["owner", "admin", "coach", "contributor", "parent", "player"] as const;
export type Role = (typeof ROLES)[number];
export type TrackStat = "goals" | "shots" | "faceoffs";

const everyone: Role[] = [...ROLES];
const managers: Role[] = ["owner", "admin"];
const staff: Role[] = ["owner", "admin", "coach"];

const table = {
  "team.archive": ["owner"],
  "team.delete": ["owner"],
  "team.manage": managers,
  "member.makeOwner": ["owner"],
  "roster.view": everyone,
  "roster.edit": managers,
  "stats.seeAll": staff,
  "events.view": everyone,
  "events.edit": managers,
  "attendance.answerAny": managers,
  "attendance.answerOwn": ["parent", "player"],
  "attendance.correct": managers,
  "attendance.readNotes": staff,
  "game.view": everyone,
  "game.setup": staff,
  "game.cancelStart": managers,
  "game.assign": managers,
  "game.recordAny": managers,
  "game.dashboard": staff,
  "game.notes": staff,
  "game.lock": managers,
  "prep.view": everyone,
} satisfies Record<string, Role[]>;

export type Action = keyof typeof table;

export function can(roles: readonly Role[], action: Action): boolean {
  return roles.some((r) => (table[action] as Role[]).includes(r));
}

/** Owners and Admins record anything; Contributors only the stat assigned to them for that game. */
export function canRecord(roles: readonly Role[], assigned: readonly TrackStat[], stat: TrackStat): boolean {
  return can(roles, "game.recordAny") || (roles.includes("contributor") && assigned.includes(stat));
}

export const STATS = [
  { key: "position", label: "Position", short: "Pos", on: true },
  { key: "number", label: "Jersey Number", short: "#", on: true },
  { key: "shoots", label: "LH/RH", short: "L/R", on: true },
  { key: "goals", label: "Goals", short: "G", on: true },
  { key: "assists", label: "Assists", short: "A", on: true },
  { key: "points", label: "Total Points", short: "PTS", on: true },
  { key: "plus", label: "Plus", short: "+", on: false },
  { key: "minus", label: "Minus", short: "−", on: false },
  { key: "plusMinus", label: "Plus/Minus", short: "+/−", on: false },
  { key: "faceoffPct", label: "Faceoff %", short: "FO%", on: false },
  { key: "attendancePct", label: "Attendance %", short: "ATT%", on: false },
] as const;
export type StatKey = (typeof STATS)[number]["key"];

/** True for someone who is only a Parent or Player, on a team that shows them just their own players' stats. */
export const ownStatsOnly = (roles: readonly Role[], teamSetting: boolean) =>
  teamSetting && roles.every((r) => r === "parent" || r === "player");

export const seesStatsOf = (viewer: { ownStatsOnly: boolean; playerIds: string[] }, playerId: string) =>
  !viewer.ownStatsOnly || viewer.playerIds.includes(playerId);

export function visibleStats(roles: readonly Role[], overrides: Record<string, boolean>): Set<StatKey> {
  const all = can(roles, "stats.seeAll");
  return new Set(STATS.filter((s) => all || (overrides[s.key] ?? s.on)).map((s) => s.key));
}
