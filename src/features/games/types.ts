// Shapes shared by the server and the device.
import type { TrackStat } from "@/lib/permissions";
import type { GameEvent, Lineup, Milestone } from "@/sports/hockey/stats";
import type { LiveRow } from "./liveRoster";

export type Op =
  | { op: "add"; event: GameEvent; reason?: string }
  | { op: "void"; id: string; at?: number; reason?: string }
  | { op: "edit"; id: string; baseVersion: number; players: GameEvent["players"]; strength: GameEvent["strength"]; at?: number; reason?: string };

export interface OpResult { status: "ok" | "rejected" | "held"; reason?: string }

export interface ViewPlayer { id: string; name: string; number: number | null; position: string | null }
export interface FeedItem { id: string; at: number; period: number; text: string; sub?: string }

export interface GameView {
  game: {
    id: string; teamId: string; stage: "scheduled" | "live" | "ended" | "locked"; opponent: string; teamName: string;
    startsAt: string; location: string; homeAway: "home" | "away"; timeZone: string; shootoutWinner: "us" | "them" | null;
  };
  serverNow: number;
  userId: string;
  can: { goals: boolean; shots: boolean; faceoffs: boolean; correct: boolean; cancelStart: boolean };
  /** Followers get no events, lineup or player list. */
  level: "staff" | "tracker" | "follower";
  events: GameEvent[];
  lineup: Lineup | null;
  players: ViewPlayer[];
  /** Missing from copies saved on a device by an older version. */
  roster?: LiveRow[];
  summary: {
    score: { us: number; them: number }; shots: { us: number; them: number };
    period: number; overtime: boolean;
    feed: FeedItem[]; momentum: { t: number; v: number }[];
    /** Missing from copies saved on a device by an older version. */
    milestones?: Milestone[];
  };
}

export const pageStat: Record<GameEvent["type"], TrackStat> = {
  goal: "goals", penalty: "goals", period_start: "goals", period_end: "goals",
  shot: "shots", goalie_change: "shots", faceoff: "faceoffs",
};

export const periodName = (p: number) => (p <= 3 ? `Period ${p}` : p === 4 ? "Overtime" : `Overtime ${p - 3}`);
