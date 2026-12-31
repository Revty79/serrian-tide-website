import { z } from "zod";

const id=z.number().int().positive().max(2147483647);
const version=z.number().int().nonnegative().max(2147483647);
const cell=z.number().int().min(0).max(32767);
export const point=z.strictObject({x:cell,y:cell});
export type Point=z.infer<typeof point>;
export const selection=z.strictObject({map:z.uuid(),pin:id});
export type Selection=z.infer<typeof selection>;
export const settings=z.strictObject({
  world:z.uuid(),map:z.uuid(),revision:id,entry:point,sight:z.int().min(1).max(32),
  floor:z.enum(["marked","open"]),camera:z.enum(["follow","explore"]),label:z.string().trim().min(1).max(80)
});
export type Settings=z.infer<typeof settings>;
export type Edge={id:string;revision:number;from:Point;to:Point;destination:string;label:string};
export type Publication=Settings&{edges:Edge[];approval:string;active:boolean;context:string|null;blocked?:number};
export type Spot=Point&{trace?:import("./motion-path").Trace;map:string;facing:import("@/features/appearances/sprite-artwork").SpriteDirection;step:number;owner:string;seen:Record<string,number[]>};
export type Room={entry:string;locations:Record<string,Spot>};
export type Pin={revision:number;data:Publication};
export type Stored<T>={revision:number;data:T};
export const mapOperation=z.discriminatedUnion("op",[
  z.strictObject({op:z.literal("approve"),expected:version,settings,confirm:z.literal(true)}),
  z.strictObject({op:z.literal("withdraw"),...selection.shape}),
  z.strictObject({op:z.literal("bind"),...selection.shape,expected:version}),
  z.strictObject({op:z.literal("arrive"),...selection.shape}),
  z.strictObject({op:z.literal("place"),...selection.shape,expected:version,character:id,at:point}),
  z.strictObject({op:z.literal("move"),...selection.shape,step:version,from:point,to:point,destination:point.optional()}),
  z.strictObject({op:z.literal("cross"),...selection.shape,step:version,from:point,edge:z.uuid(),targetPin:id}),
]);
export type MapOperation=z.infer<typeof mapOperation>;
export const requestScope=z.strictObject({campaign:id,session:id.optional(),scene:id.optional(),player:id.optional(),preview:id.optional(),focus:id.optional()});
export {same} from "./travel";
export const index=(a:Point,width:number)=>a.y*width+a.x;
export const coordinates=(k:number,width:number)=>({x:k%width,y:Math.floor(k/width)});
