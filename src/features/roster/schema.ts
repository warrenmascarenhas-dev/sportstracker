import { z } from "zod";

export const playerRow = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  jersey_number: z.number().int().min(0).max(99).nullable(),
  position: z.enum(["C", "LW", "RW", "D", "G"]),
  shoots: z.enum(["L", "R"]).nullable(),
});
