import {z} from "zod";
import {mapDocument,mapChunk} from "./map-document";
const id=z.string().uuid(),rev=z.number().int().positive(),details={name:z.string().trim().min(1).max(160),description:z.string().max(12000),geographyId:id.nullable(),protected:z.boolean()},scope={requestId:id,mapId:id};
export const pixelMapCommand=z.discriminatedUnion("action",[
 z.object({...scope,...details,action:z.literal("create"),from:z.object({mapId:id,revision:rev}).strict().optional(),document:mapDocument,bodies:z.record(z.string().regex(/^[a-f0-9]{64}$/),mapChunk)}).strict(),
 z.object({...scope,...details,action:z.literal("save"),revision:rev,document:mapDocument,bodies:z.record(z.string().regex(/^[a-f0-9]{64}$/),mapChunk)}).strict(),
 z.object({...scope,action:z.literal("duplicate"),revision:rev,name:details.name}).strict(),
 z.object({...scope,action:z.literal("relocate-structure"),revision:rev,objectId:id,targetMapId:id,targetRevision:rev,targetLayer:id,x:z.number().int().min(0).max(32767),y:z.number().int().min(0).max(32767)}).strict(),
 z.object({...scope,action:z.enum(["archive","restore"]),revision:rev}).strict(),
 z.object({...scope,action:z.literal("checkpoint"),revision:rev,label:z.string().trim().min(1).max(160)}).strict(),
 z.object({...scope,action:z.literal("restore-version"),revision:rev,sourceRevision:rev,confirm:z.literal(true)}).strict(),
]);
export type PixelMapCommand=z.infer<typeof pixelMapCommand>;
