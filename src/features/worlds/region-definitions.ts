import {z} from "zod";
const id=z.string().uuid(),revision=z.number().int().positive();
export const regionDefinitionDraft=z.object({name:z.string().trim().min(1).max(160),description:z.string().max(12000),kind:z.enum(["continent","island","location"]).optional(),context:z.enum(["place","region","local area"]),parentId:id.nullable()}).strict();
export const regionDefinitionCommand=z.discriminatedUnion("action",[
 z.object({action:z.literal("save"),requestId:id,id:id.nullable(),revision:revision.nullable(),draft:regionDefinitionDraft}).strict(),
 z.object({action:z.enum(["archive","restore"]),requestId:id,id,revision}).strict(),
 z.object({action:z.literal("move-town"),requestId:id,id,revision,parentId:id.nullable()}).strict(),
]);
export type RegionDefinition={id:string;parentId:string|null;name:string;description:string;kind:string;context:string;revision:number;archived:boolean};
