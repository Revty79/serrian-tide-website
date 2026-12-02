import {z} from "zod";
export const updateDecisionSchema=z.object({unitKey:z.string().min(1).max(300),decision:z.enum(["import","retain","defer"]),replaceConflict:z.boolean().default(false),unlinkRelationships:z.boolean().default(false)}).strict();
export const updateConfigSchema=z.object({releaseId:z.string().uuid(),decisions:z.array(updateDecisionSchema).min(1).max(100)}).strict().superRefine((v,c)=>{if(new Set(v.decisions.map(d=>d.unitKey)).size!==v.decisions.length)c.addIssue({code:"custom",message:"Choose each content unit once."});});
export const updateApplySchema=z.object({requestId:z.string().uuid(),previewId:z.string().uuid(),confirm:z.literal(true)}).strict();
export type UpdateConfig=z.infer<typeof updateConfigSchema>;
export type UpdateUnit={unitKey:string;family:string;name:string;status:"new"|"modified"|"archived"|"unavailable-or-removed"|"unchanged";conflict:boolean;sourceHash:string;acceptedReleaseId:string;dependencies:string[];dependencyNames:Record<string,string>;missingDependencies:string[];changes:{table:string;kind:"added"|"modified"|"absent";fields:string[]}[];records:number;localRecords:number;relationshipRemovals:number};
export type UpdatePreview={id:string;releaseId:string;revision:number;fingerprint:string;units:UpdateUnit[];issues:string[];decisions:UpdateConfig["decisions"];dependencies:{kind:string;id:string|number;problem:string|null}[]};
