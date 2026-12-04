import { z } from "zod";

const cell = z.number().int().min(0).max(32767);
export const mapTransitionEndpoint = z.object({ mapId: z.uuid(), x: cell, y: cell }).strict();
export type MapTransitionEndpoint = z.infer<typeof mapTransitionEndpoint>;

const details = {
  name: z.string().trim().min(1).max(160),
  classification: z.string().trim().min(1).max(80),
  source: mapTransitionEndpoint,
  destination: mapTransitionEndpoint,
  reciprocal: z.boolean(),
  protected: z.boolean(),
};
const identity = { id: z.uuid(), requestId: z.uuid() };
const revision = z.number().int().positive();

export const mapTransitionCommand = z.discriminatedUnion("action", [
  z.object({ ...identity, ...details, action: z.literal("create") }).strict(),
  z.object({ ...identity, ...details, action: z.literal("edit"), revision }).strict(),
  z.object({ ...identity, action: z.enum(["archive", "restore"]), revision }).strict(),
]);
export type MapTransitionCommand = z.infer<typeof mapTransitionCommand>;

export type MapTransition = {
  id: string;
  revision: number;
  name: string;
  classification: string;
  source: MapTransitionEndpoint & { name: string };
  destination: MapTransitionEndpoint & { name: string };
  protected: boolean;
  reciprocal: boolean;
  archived: boolean;
};
