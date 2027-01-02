import { z } from "zod";
import { statProblem, STORED, type ImportedStats } from "./statSheet";

export const playerRow = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  jersey_number: z.number().int().min(0).max(99).nullable(),
  position: z.enum(["C", "LW", "RW", "D", "G"]),
  shoots: z.enum(["L", "R"]).nullable(),
});

export const statRows = z.array(z.object({
  player_id: z.uuid(),
  stats: z.partialRecord(z.enum(STORED), z.number()).refine((s) => Object.keys(s).length > 0 && !statProblem(s as ImportedStats)),
})).min(1).max(200);
