import type { SpriteDirection } from "@/features/appearances/sprite-artwork";
import type { MotionSheet } from "./motion-sheet";
import type { Waypoint } from "./motion-path";

export type TableToken = {
  id: number; x: number; y: number;
  name: string; mine: boolean; facing: SpriteDirection;
  sprite?: string;
  denied?: boolean;
  path?: Waypoint[];
  art?: { key: string; identity: string; bundled: boolean; sheet: MotionSheet };
};
