import {discovery,type Secret} from "@/features/tabletop-environment/discovery-model";
import {z} from "zod";
import {point,selection,type Point} from "@/features/tabletop-map/model";

const id=z.int().positive().max(2147483647);
const uid=z.uuid();
const version=z.int().nonnegative().max(2147483647);
const text=z.string().trim().max(1000);
export const objectTypes=["door","entrance","chest","container","ground","sign","book","letter","furniture","lever","switch","search","object","person"] as const;
export const actions=["Examine","Read","Search","Open","Close","Unlock","Lock","Enter","Activate","Deactivate","Use","Take","Place","Talk","Trade"] as const;
export const modes=["automatic","review","manual"] as const;
const audience=z.enum(["public","hidden","discoverable","selected","private"]);
const subject={id:uid,version:id};
const location={where:selection.extend(point.shape).strict().optional()};
const amount=z.int().positive().max(1000);
const stack={item:id,instance:id.nullable(),amount,inventory:version};
const portrayal=z.strictObject({
  npc:id.optional(),contact:uid.optional(),look:uid.optional(),role:text.max(80),relationships:text,
  handout:id.optional(),choices:z.array(z.strictObject({prompt:text.min(1).max(120),answer:text.min(1)})).max(5)
});
const configure=z.strictObject({
  op:z.literal("configure"),prior:z.strictObject(subject).optional(),...location,
  type:z.enum(objectTypes),name:z.string().trim().min(1).max(100),description:text,
  contents:text,notes:text,visibility:audience,readers:z.array(id).max(300),
  control:z.enum(["default",...modes]),width:id.max(12),height:id.max(12),
  edge:uid.optional(),automatic:z.boolean(),key:id.optional(),locked:z.boolean(),open:z.boolean(),
  deposit:z.boolean(),take:z.boolean(),discoverAt:uid.optional(),person:portrayal.optional()
});
const intent=z.strictObject({op:z.literal("act"),...subject,action:z.enum(actions),
  step:version,pin:version,answer:z.int().min(0).max(4).optional(),say:text.optional(),inventory:version.optional(),lot:uid.optional(),cargo:z.strictObject(stack).optional(),amount:amount.optional()});
const source=z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("attribute"),attributeKey:z.enum(["STR","DEX","CON","INT","WIS","CHR"])}),
  z.strictObject({kind:z.literal("skill"),endpointSkillId:id,rootToEndpointSkillIds:z.array(id).min(1).max(100)})
]);
export const interaction=z.discriminatedUnion("op",[
  configure,intent,discovery,
  z.strictObject({op:z.literal("merchant"),...subject,shop:id.optional(),name:text.max(100)}),
  z.strictObject({op:z.literal("storefront"),...subject,expected:version,open:z.boolean(),review:z.boolean(),retain:z.boolean(),reason:text.min(1)}),
  z.strictObject({op:z.literal("stock"),...subject,item:id,offering:id.optional(),expected:version,
    count:version.max(1000000).nullable(),sell:z.number().nonnegative().max(1e9).nullable(),buy:z.number().nonnegative().max(1e9).nullable(),
    enabled:z.boolean(),reason:text.min(1)}),
  z.strictObject({op:z.literal("offer"),...subject,cargo:z.strictObject(stack)}),
  z.strictObject({op:z.literal("receive"),...subject,lot:uid,inventory:version,amount}),
  z.strictObject({op:z.literal("keep"),...subject}),
  z.strictObject({op:z.literal("speak"),...subject,listener:id,say:text,returnToScript:z.boolean()}),
  z.strictObject({op:z.literal("mode"),expected:version,mode:z.enum(modes),passive:z.boolean().optional(),campaign:z.boolean().optional(),policy:version.optional()}),
  z.strictObject({op:z.literal("remove"),...subject}),
  z.strictObject({op:z.literal("rule"),request:uid,result:z.enum(["allow","deny","manual"]),note:text}),
  z.strictObject({op:z.literal("check"),request:uid,source,purpose:text.min(1).max(500)}),
  z.strictObject({op:z.literal("drop"),step:version,pin:version,...stack}),
]);
export type Command=z.infer<typeof interaction>;
export type Intent=z.infer<typeof intent>;
export type Action=typeof actions[number];
export type Audience={id:number;owner:string};
export type Lot={id:string;character:number;item:number;instance:number|null;custody:number|null;quantity:number;label:string};
export type Portrayal=z.infer<typeof portrayal>;
export type Talk={actor:Audience;manual:boolean;last?:string;reply?:string};
export type Target=Omit<z.infer<typeof configure>,"op"|"prior"|"readers">&{
  id:string;version:number;readers:Audience[];inspected:Audience[];learned:Audience[];lots:Lot[];talks?:Talk[];saved?:number;merchant?:{id:number;temporary:boolean;visitors:(Audience&{visit:number})[]};
};
export type Request={id:string;manual?:boolean;actor:Audience;intent:Intent;drop?:boolean;check?:number};
export type PendingEvent={id:string;hazard:string;actor:Audience;at:Point;map:string;trigger:"entry"|"warning"|"activate"|"applied";destination?:Point;roll?:number;batch?:number;reaction?:boolean;encounter?:number;};
export type Scene={events?:PendingEvent[];resume?:{actor:Audience;map:string;to:Point;step:number}[];hazards?:import("@/features/tabletop-environment/hazard-model").Hazard[];secrets?:Secret[];environment?:Record<string,import("@/features/tabletop-environment/model").Conditions>;targets:Target[];requests:Request[];replies?:{actor:Audience;note:string}[]};
export type Mode=typeof modes[number];
export type Access={mode:Mode;version:number;passive:boolean;policy:number};
export const canSee=(t:Target,who:Audience)=>t.visibility==="public"||(t.visibility!=="private"&&includes(t.readers,who));
export const includes=(list:Audience[],who:Audience)=>list.some(a=>a.id===who.id&&a.owner===who.owner);
export function covers(target:Target,p:Point){
  const a=target.where;
  return !!a&&p.x>=a.x&&p.y>=a.y&&p.x<a.x+target.width&&p.y<a.y+target.height;
}
export function cells(t:Target){
  const a=t.where;
  return a?Array.from({length:t.width*t.height},(_,i)=>({x:a.x+i%t.width,y:a.y+Math.floor(i/t.width)})):[];
}
export const closable=(t:Target)=>["door","chest","container"].includes(t.type);
export const holds=(t:Target)=>["chest","container","ground","person"].includes(t.type);
export const needsReview=(t:Target,mode:Mode)=>(t.control==="default"?mode:t.control)!=="automatic";
