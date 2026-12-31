import {z} from "zod";
import {point,selection,type Point} from "@/features/tabletop-map/model";
import type {Audience} from "@/features/tabletop-interaction/model";
import {method} from "./discovery-model";

const id=z.int().positive().max(2147483647);
const short=z.string().trim().min(1).max(100);
const note=z.string().trim().min(1).max(500);
const ref={id:z.uuid(),version:id};
export const categories=["Trap","Pressure plate","Fire","Gas","Flood","Collapse","Weather","Terrain","Encounter boundary","Notification area","Puzzle mechanism","Other"] as const;
export const verbs=["Examine","Detect","Avoid","Disarm","Bypass","Reset"] as const;
const add=z.strictObject({op:z.literal("add"),kind:z.enum(categories),control:z.enum(["default","manual","review","automatic"]).optional(),name:short,publicName:short,detail:note,reason:note,
  field:selection.extend({from:point,to:point}).strict().optional(),
  trigger:z.enum(["manual","entry","round"]),once:z.boolean(),hidden:z.boolean(),stop:z.boolean(),
  blocked:z.boolean(),reveal:z.boolean(),damage:id.max(1000000).optional(),location:z.int().min(0).max(9).optional(),
  check:method.optional(),tool:id.optional(),automatic:z.array(z.enum(verbs)).max(6),
  limit:id.max(10000).optional()});
const attempt=z.strictObject({op:z.literal("attempt"),...ref,verb:z.enum(verbs),step:z.int().nonnegative(),pin:z.int().nonnegative()});
const decide=z.strictObject({op:z.literal("manage"),...ref,
  decision:z.enum(["Trigger","Expose","Approve","Decline","Reset","Disarm","Destroy","Retire","Allow retry","Tick"]),
  character:id.optional(),reason:note});
export const adjudicate=z.strictObject({op:z.literal("adjudicate"),event:z.uuid(),choice:z.enum(["resolve","resume","dismiss","cancel","reveal","reaction","roll","modify"]),reason:note,damage:id.max(1000000).optional(),check:method.optional()});
const share=z.strictObject({op:z.literal("share"),...ref,with:id.optional(),activate:z.boolean(),mark:z.boolean().optional()});
export const hazard=z.strictObject({kind:z.literal("hazard"),order:z.discriminatedUnion("op",[add,attempt,decide,adjudicate,share])});
export type Order=z.infer<typeof hazard>["order"];
export type Action=typeof verbs[number];
export type Event={actor:Audience;verb:Action;status:"Review"|"Failed"|"Allowed";roll?:number};
export type Hazard=Omit<z.infer<typeof add>,"op">&{id:string;by:string;version:number;state:"Armed"|"Triggered"|"Disarmed"|"Destroyed";
  attempts:Event[];bypassed:Audience[];readers:Audience[];hits:number;marked?:Audience[];noticed?:Audience[];lastRound?:string};
export function inside(h:Hazard,p:Point){
  const f=h.field;
  return f&&p.x>=f.from.x&&p.y>=f.from.y&&p.x<=f.to.x&&p.y<=f.to.y;
}
