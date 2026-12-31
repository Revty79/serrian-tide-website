import {z} from "zod";
import {point,selection} from "@/features/tabletop-map/model";
import type {Audience} from "@/features/tabletop-interaction/model";

const id=z.int().positive().max(2147483647);
const name=z.string().trim().min(1).max(160);
const clue=z.string().trim().min(1).max(500);
export const method=z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("attribute"),attributeKey:z.enum(["STR","DEX","CON","INT","WIS","CHR"])}),
  z.strictObject({kind:z.literal("skill"),endpointSkillId:id,rootToEndpointSkillIds:z.array(id).min(1).max(100)})
]);
const add=z.strictObject({act:z.literal("set"),label:name,clue,trigger:z.enum(["passive","search","sound"]),
  check:method.optional(),policy:z.enum(["rule","check","grant"]),share:z.boolean(),
  target:z.uuid().optional(),field:selection.extend({at:point,radius:z.int().min(0).max(32)}).strict().optional(),
  room:z.strictObject({from:point,to:point}).optional()});
const search=z.strictObject({act:z.literal("search"),target:z.uuid().optional(),area:z.strictObject({from:point,to:point}).optional(),ahead:point.optional(),step:z.int().nonnegative(),pin:z.int().nonnegative()});
const decision=z.strictObject({act:z.literal("decide"),id:z.uuid(),version:id,character:id,reason:name,
  choice:z.enum(["grant","miss","retry","roll","share","remove"]),check:method.optional()});
export const discovery=z.strictObject({op:z.literal("discovery"),order:z.discriminatedUnion("act",[add,search,decision])});
export type Detection=z.infer<typeof discovery>["order"];
export type Attempt={actor:Audience;status:"Review"|"Found"|"Missed";batch?:number;roll?:number};
export type Secret=Omit<z.infer<typeof add>,"act">&{id:string;version:number;by:string;attempts:Attempt[]};
export type Veil={id:string;from:{x:number;y:number};to:{x:number;y:number};allowed:Audience[]};
