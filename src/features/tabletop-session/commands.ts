import {hazard} from "@/features/tabletop-environment/hazard-model";
import {environment} from "@/features/tabletop-environment/model";
import {battle} from "@/features/tabletop-battle/model";
import {interaction} from "@/features/tabletop-interaction/model";
import {mapOperation,selection} from "@/features/tabletop-map/model";
import {sheetParts} from "@/features/tabletop-multiplayer/model";
import { z } from "zod";

const integer = (min:number,max=2147483647) => z.union([z.number(), z.string().regex(/^(0|[1-9][0-9]{0,9})$/)])
  .transform(value=>Number(value)).pipe(z.number().int().min(min).max(max));
const id = integer(1);
const label = z.string().trim().min(1).max(150);
const ids = z.array(id).max(300).refine(v => new Set(v).size === v.length).default([]);
const handle = z.string().trim().min(1).max(100);
const text = z.string().trim().max(12000).default("");
const confirmed = z.literal("yes");
const amount = integer(0).default(0);
export const categories = ["Important story development","Experience award pending","Outstanding consequence","Player achievement","Future adventure hook","Campaign canon","Custom","Private note"] as const;
export const command = z.discriminatedUnion("kind",[
  battle,environment,hazard,
  z.object({kind:z.literal("interact"),operation:interaction}),
  z.object({kind:z.literal("atlas"),operation:mapOperation}),
  z.object({kind:z.literal("pause"),paused:z.boolean(),revision:amount,target:z.enum(["table","scene","character"]).optional(),character:id.optional()}),
  z.object({kind:z.literal("physical"),character:id.optional(),mode:z.enum(["allow","confirm","website","inherit"]),revision:amount}),
  z.object({kind:z.literal("review"),key:z.string().regex(/^[a-f0-9]{64}$/),accept:z.boolean()}),
  z.object({kind:z.literal("sheetPolicy"),enabled:z.boolean(),revision:amount}),
  z.object({kind:z.literal("sheetAccess"),characters:ids,revision:amount,policy:amount,review:z.string().regex(/^[a-f0-9]{64}$/),
    parts:z.array(z.enum(sheetParts)).max(sheetParts.length).refine(v=>new Set(v).size===v.length),confirmed}),
  z.object({kind:z.literal("result"),roll:id,characters:ids,revision:amount,confirmed}),
  z.object({kind:z.literal("transfer"),character:id,destination:id,confirmed}),
  z.object({kind:z.literal("invite"), username:handle}),
  z.object({kind:z.literal("invitation"), invite:id, revision:id, answer:z.enum(["accept","decline","revoke","resend"])}),
  z.object({kind:z.literal("quick"),map:selection.optional(), title:z.string().trim().max(150).default(""), body:text, characters:ids, confirmed}),
  z.object({kind:z.literal("start"),map:selection.optional(), opening:id.nullable(), version:handle, confirmed}),
  z.object({kind:z.literal("opening"), opening:id.nullable(), revision:amount}),
  z.object({kind:z.literal("admit"), characters:ids}),
  z.object({kind:z.literal("duplicate"), encounter:id.optional(), title:label}),
  z.object({kind:z.literal("assign"), character:id, current:handle, recipient:handle, confirmed}),
  z.object({kind:z.literal("material"), type:z.enum(["note","group","handout","reward","reinforcement"]),
    title:label, body:text, instructions:z.string().trim().max(4000).default(""), characters:ids,
    item:id.optional(), credits:amount, experience:amount, fame:amount, quintessence:amount,
    creature:id.optional(), quantity:integer(1,100).default(1), encounter:id.optional(),
    location:label.optional(), picture:id.optional(), edit:id.optional(), revision:id.optional()}),
  z.object({kind:z.literal("share"), handout:id, revision:id, characters:ids, confirmed}),
  z.object({kind:z.literal("say"), speaker:z.enum(["player","god","narration","npc"]), npc:id.optional(), body:z.string().min(1).max(1000)}),
  z.object({kind:z.literal("moment"), caption:label, category:z.enum(categories), body:z.string().trim().max(4000),
    anchor:z.string().regex(/^[a-z-]+:[0-9]+$/).optional(), character:id.optional()}),
  z.object({kind:z.literal("award"), character:id, reason:z.string().trim().min(1).max(1000),
    experience:amount, fame:amount, quintessence:amount, confirmed}),
]);
export const envelope = z.object({request:z.string().uuid(),campaign:id,session:id.optional(),scene:id.optional(),
  player:id.optional(), playRevision:integer(0).optional(), action:command});
export type Operation = z.infer<typeof command>;
export type Input = z.infer<typeof envelope>;
export type AtTable = Omit<Input,"action"|"request">;
export type Result = {message:string; interrupted?:boolean; session?:number; scene?:number; encounter?:number};
export const bookmarkLabel = (category:string) => category === "Private note" ? category : category === "Campaign canon" ? category : "Bookmark · "+category;
