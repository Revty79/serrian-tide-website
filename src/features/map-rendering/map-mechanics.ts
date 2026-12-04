import { z } from "zod";

export const mapMechanics = z.object({
  classification: z.string().max(160).optional(),
  passability: z.enum(["unspecified", "open", "blocked"]).optional(),
  elevation: z.number().finite().min(-100000).max(100000).optional(),
  wall: z.boolean().optional(),
  door: z.enum(["unspecified", "open", "closed"]).optional(),
  cover: z.string().max(160).optional(),
  obstructsVisibility: z.boolean().optional(),
  interactive: z.boolean().optional(),
  connection: z.string().max(300).optional(),
  movementNotes: z.string().max(500).optional(),
  hazard: z.string().max(500).optional(),
  interaction: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
}).strict();

export type MapMechanics = z.infer<typeof mapMechanics>;
