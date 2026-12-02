import "server-only";
import {randomUUID} from "node:crypto";
import {and,eq,sql} from "drizzle-orm";
import {z} from "zod";
import {db} from "@/db";
import {worldCampaignContinuity,worldContinuityOperation,worldContinuityPreview} from "@/db/world-continuity-schema";
import {authorizeWorldRead,finishWorldContentWrite,lockWorldForWrite,type WorldTransaction} from "./world-access-service";
import {lockContinuityCampaign,snapshotUsageDependencies} from "./world-continuity-service";
import {authorizedSourceRelease,sourceReleaseChoices,sourceReleaseRows} from "./world-source-release-service";
import {lockWorldUsage,currentWorldUsageActor} from "./world-usage-service";
import {checkWorldUsageDependencies} from "./world-usage-dependencies";
import {stableWorldJson,worldContentHash,type WorldSnapshotRow} from "./world-continuity-codec";
import {continuityUpdateState,remapUnitKey,removableRelationships,sourceUnitHash,storeContinuityUnitState} from "./world-continuity-update-state";
import {importContinuityRows} from "./world-continuity-import";
import {updateApplySchema,updateConfigSchema,type UpdateConfig,type UpdateUnit,type UpdatePreview} from "./world-continuity-updates";
import {WorldError,worldUnavailable} from "./world-errors";
import {recordSourceUse} from "./source-rights-store";

async function updateContext(tx:WorldTransaction,userId:string,worldId:string,write=false){
 if(!(await tx.execute<{ready:boolean}>(sql`select to_regclass('public.world_continuity_unit') is not null ready`)).rows[0].ready)throw new WorldError("Selective importing requires migration 0172. Existing acquired definitions remain retained.",503);
 const row=(await tx.execute<{contextId:string;campaignId:number;sourceWorldId:string;sourceTimelineId:string;releaseId:string;revision:number;timelineId:string;removed:boolean}>(sql`select x.context_id "contextId",c.campaign_id "campaignId",c.world_id "sourceWorldId",c.timeline_id "sourceTimelineId",x.release_id "releaseId",x.revision,t.id "timelineId",c.removed_at is not null removed from world_campaign_continuity x join world_campaign_context c on c.id=x.context_id join world_timeline t on t.world_id=x.world_id and t.is_primary where x.world_id=${worldId}`)).rows[0];
 if(!row)throw worldUnavailable();await lockContinuityCampaign(tx,userId,row.campaignId,write);
 if(write){if(row.removed)throw new WorldError("Restore this Campaign association before importing new source content. Acquired definitions remain retained.",409);await lockWorldForWrite(tx,userId,worldId,"owner");}
 else if((await authorizeWorldRead(userId,worldId,false,"owner",tx)).permission.role!=="owner")throw worldUnavailable();
 const [fresh]=await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId,row.contextId));return{...row,revision:fresh.revision};
}
type UpdateContext=Awaited<ReturnType<typeof updateContext>>;
function groups(rows:WorldSnapshotRow[]){const result=new Map<string,WorldSnapshotRow[]>();for(const r of rows){const list=result.get(r.unitKey)??[];list.push(r);result.set(r.unitKey,list);}return result;}
function label(rows:WorldSnapshotRow[],fallback:string){const values=rows.filter(r=>!r.tableName.endsWith("_head"));return String(values.find(r=>typeof r.payload.name==="string")?.payload.name??values.find(r=>typeof r.payload.title==="string")?.payload.title??fallback);}
async function updatePlan(tx:WorldTransaction,userId:string,worldId:string,context:UpdateContext,releaseId:string){
 const {release,authority}=await authorizedSourceRelease(tx,userId,releaseId);
 if(release.worldId!==context.sourceWorldId||release.timelineId!==context.sourceTimelineId)throw worldUnavailable();
 const rows=await sourceReleaseRows(tx,releaseId),initial=await sourceReleaseRows(tx,context.releaseId),state=await continuityUpdateState(tx,context.contextId,worldId,context.timelineId),incoming=groups(rows),original=groups(initial),byKey=new Map(rows.map(r=>[r.key,r]));
 const units:UpdateUnit[]=[];
 for(const unitKey of new Set([...state.byUnit.keys(),...incoming.keys()])){
  const proposed=incoming.get(unitKey)??[],old=state.byUnit.get(unitKey)??[],marker=state.markers.find(m=>m.unit.unitKey===unitKey)?.unit;
  const acceptedReleaseId=marker?.releaseId??context.releaseId,baselineHash=marker?.sourceHash??sourceUnitHash(original.get(unitKey)??[]),sourceHash=sourceUnitHash(proposed);
  const changed=baselineHash!==sourceHash,conflict=worldContentHash(state.currentState(unitKey))!==worldContentHash(state.baselineState(unitKey));
  const catalogPins=proposed.filter(r=>r.tableName==="world_shop_offering").flatMap(r=>rows.filter(p=>p.tableName==="@catalog_item"&&p.payload.id===r.payload.item_id));
  const rightsPins=proposed.length&&!proposed.every(r=>r.referenceOnly)?rows.filter(r=>r.tableName==="@source_rights"):[];
  const dependencyKeys=[...proposed.flatMap(r=>r.dependencies),...catalogPins.map(r=>r.key),...rightsPins.map(r=>r.key)];
  const dependencies=[...new Set(dependencyKeys.map(k=>byKey.get(k)?.unitKey).filter((k):k is string=>!!k&&k!==unitKey))].sort();
  const missingDependencies=[...new Set(dependencyKeys.filter(k=>!proposed.some(r=>r.key===k)&&(!state.lineage.some(m=>m.sourceKey===k)||[...catalogPins,...rightsPins].some(p=>p.key===k&&!state.lineage.some(m=>m.sourceKey===k&&m.sourceHash===p.hash)))).map(k=>byKey.get(k)?.unitKey??`unavailable:${k}`))].sort();
  const changes:UpdateUnit["changes"]=[];
  for(const row of proposed){const prior=old.find(r=>r.sourceKey===row.key),fields=Object.keys(row.payload).filter(k=>!["created_at","updated_at","creator_id","author_id"].includes(k)&&stableWorldJson(row.payload[k])!==stableWorldJson(prior?.source[k]??null));if(!prior||fields.length)changes.push({table:row.tableName,kind:prior?"modified":"added",fields});}
  for(const prior of old)if(!proposed.some(r=>r.key===prior.sourceKey))changes.push({table:prior.tableName,kind:"absent",fields:[]});
  const archived=proposed.some(r=>r.payload.archived===true||r.payload.archived_at!=null||r.payload.removed_at!=null);
  units.push({unitKey,family:proposed[0]?.family??original.get(unitKey)?.[0]?.family??"retained",name:label(proposed.length?proposed:original.get(unitKey)??[],unitKey),status:!proposed.length?"unavailable-or-removed":!old.length?"new":!changed?"unchanged":archived?"archived":"modified",conflict,sourceHash,acceptedReleaseId,dependencies,dependencyNames:{},missingDependencies,changes,records:proposed.length,localRecords:old.length,relationshipRemovals:old.filter(r=>removableRelationships.has(r.tableName)&&r.current&&!proposed.some(p=>p.key===r.sourceKey)).length});
 }
 const names=new Map(units.map(u=>[u.unitKey,u.name]));for(const unit of units)unit.dependencyNames=Object.fromEntries(unit.dependencies.map(key=>[key,names.get(key)??"Unavailable dependency"]));
 units.sort((a,b)=>a.name.localeCompare(b.name)||a.unitKey.localeCompare(b.unitKey));
 return{context,release,authority,rows,state,incoming,units};
}
async function selectedUpdatePlan(tx:WorldTransaction,userId:string,worldId:string,context:UpdateContext,config:UpdateConfig){
 const plan=await updatePlan(tx,userId,worldId,context,config.releaseId),issues:string[]=[],units:UpdateUnit[]=[],chosen=new Set(config.decisions.filter(d=>d.decision==="import").map(d=>d.unitKey));
 if(context.removed)issues.push("Restore this Campaign association before accepting new source content.");
 for(const decision of config.decisions){const unit=plan.units.find(u=>u.unitKey===decision.unitKey);if(!unit)throw worldUnavailable();units.push(unit);if(decision.decision!=="import")continue;if(unit.status==="unavailable-or-removed")issues.push(`${unit.name}: unavailable source content cannot be imported; retain or defer its acquired representation.`);if(unit.conflict&&!decision.replaceConflict)issues.push(`${unit.name}: explicitly confirm replacement of this Campaign's changes, or retain/defer.`);for(const dependency of unit.missingDependencies)if(!chosen.has(dependency))issues.push(`${unit.name}: also explicitly review and import dependency ${plan.units.find(u=>u.unitKey===dependency)?.name??"unavailable dependency"}.`);}
 const rows=plan.rows.filter(r=>chosen.has(r.unitKey));
 const itemPins=plan.rows.filter(r=>r.tableName==="@catalog_item"&&rows.some(o=>o.tableName==="world_shop_offering"&&o.payload.item_id===r.payload.id));
 const dependencies=await checkWorldUsageDependencies(tx,userId,context.campaignId,snapshotUsageDependencies([...rows,...itemPins]));
 for(const dependency of dependencies)if(dependency.problem)issues.push("An independently licensed catalog or artwork dependency is unavailable. Review its existing authorization before importing.");
 const fingerprint=worldContentHash({config,revision:context.revision,authority:plan.authority,units:units.map(u=>({unitKey:u.unitKey,sourceHash:u.sourceHash,current:plan.state.currentState(u.unitKey),baseline:plan.state.baselineState(u.unitKey),accepted:u.acceptedReleaseId})),dependencies});
 return{...plan,selected:units,selectedRows:rows,dependencies,issues:[...new Set(issues)],fingerprint};
}
export async function sourceUpdatePage(userId:string,worldId:string,input:unknown){
 const q=z.object({releaseId:z.string().uuid().optional(),offset:z.number().int().min(0).max(40000).default(0),search:z.string().max(160).default(""),includeUnchanged:z.boolean().default(false)}).strict().parse(input);
 const context=await db.transaction(tx=>updateContext(tx,userId,worldId));
 if(!q.releaseId){const choices=await sourceReleaseChoices(userId,{worldId:context.sourceWorldId,offset:q.offset});return{releases:choices.releases.filter(r=>r.timelineId===context.sourceTimelineId),hasMore:choices.hasMore,initialReleaseId:context.releaseId};}
 return db.transaction(async tx=>{const fresh=await updateContext(tx,userId,worldId),plan=await updatePlan(tx,userId,worldId,fresh,q.releaseId!);const units=plan.units.filter(u=>(q.includeUnchanged||u.status!=="unchanged")&&u.name.toLocaleLowerCase().includes(q.search.toLocaleLowerCase()));return{units:units.slice(q.offset,q.offset+50),hasMore:units.length>q.offset+50,revision:fresh.revision,releaseId:plan.release.id,sourceName:plan.release.name,preparedAt:plan.release.createdAt.toISOString()};});
}
export async function sourceUpdateDetail(userId:string,worldId:string,releaseId:string,unitKey:string,offset=0){
 z.string().uuid().parse(releaseId);z.string().max(300).parse(unitKey);z.number().int().min(0).max(40000).parse(offset);
 return db.transaction(async tx=>{
  const context=await updateContext(tx,userId,worldId),plan=await updatePlan(tx,userId,worldId,context,releaseId),unit=plan.units.find(u=>u.unitKey===unitKey);if(!unit)throw worldUnavailable();
  const old=plan.state.byUnit.get(unitKey)??[],proposed=plan.incoming.get(unitKey)??[],keys=[...new Set([...proposed.map(r=>r.key),...old.map(r=>r.sourceKey)])];
  const activeHead=old.find(r=>r.tableName.endsWith("_head"))?.current;
  const sourceHead=proposed.find(r=>r.tableName.endsWith("_head"))?.payload;
  const localUnit=remapUnitKey(unitKey,plan.state.ids);
  const rows=keys.slice(offset,offset+10).map(key=>{
   const incoming=proposed.find(r=>r.key===key),prior=old.find(r=>r.sourceKey===key);
   let current=prior?.current??null;
   if(incoming&&sourceHead&&activeHead&&[incoming.payload.id,incoming.payload.version_id].includes(sourceHead.version_id)){
    current=plan.state.snapshot.find(r=>r.tableName===incoming.tableName&&r.unitKey===localUnit&&[r.payload.id,r.payload.version_id].includes(activeHead.version_id))?.payload??current;
   }
   return{key,table:incoming?.tableName??prior!.tableName,source:incoming?.payload??null,current,accepted:prior?.source??null};
  });
  if(Buffer.byteLength(JSON.stringify(rows))>33554432)throw new WorldError("This detail exceeds the 32 MiB response allowance. No content was changed.",413);
  return{unit,rows,hasMore:keys.length>offset+10};
 });
}
export async function previewSourceUpdates(userId:string,worldId:string,input:unknown):Promise<UpdatePreview>{
 const config=updateConfigSchema.parse(input);return db.transaction(async tx=>{const context=await updateContext(tx,userId,worldId),actor=await currentWorldUsageActor(tx,userId,true);void actor;const count=(await tx.execute<{n:number}>(sql`select count(*)::int n from world_continuity_preview where actor_id=${userId} and created_at>clock_timestamp()-interval '1 hour'`)).rows[0].n;if(count>=100)throw new WorldError("At most 100 continuity previews can be recorded per hour.",429);const plan=await selectedUpdatePlan(tx,userId,worldId,context,config),id=randomUUID(),summary={releaseId:config.releaseId,revision:context.revision,fingerprint:plan.fingerprint,units:plan.selected,issues:plan.issues,decisions:config.decisions,dependencies:plan.dependencies};await tx.insert(worldContinuityPreview).values({id,actorId:userId,campaignId:context.campaignId,releaseId:config.releaseId,inputHash:worldContentHash(config),config:{kind:"source-updates",worldId,config},entitlement:plan.authority,summary});const fresh=await authorizedSourceRelease(tx,userId,config.releaseId);if(stableWorldJson(fresh.authority)!==stableWorldJson(plan.authority))throw new WorldError("Source authority changed during preview. Review again.",409);return{id,...summary};});
}
export async function applySourceUpdates(userId:string,worldId:string,input:unknown){
 const command=updateApplySchema.parse(input),hash=worldContentHash(command);return db.transaction(async tx=>{
  const context=await updateContext(tx,userId,worldId,true),[retry]=await tx.select().from(worldContinuityOperation).where(and(eq(worldContinuityOperation.actorId,userId),eq(worldContinuityOperation.requestId,command.requestId)));
  if(retry){if(retry.contextId!==context.contextId||retry.inputHash!==hash||retry.action!=="source-updates")throw new WorldError("This retained import request has different original details.",409);return retry.result;}
  const [preview]=await tx.select().from(worldContinuityPreview).where(and(eq(worldContinuityPreview.id,command.previewId),eq(worldContinuityPreview.actorId,userId),eq(worldContinuityPreview.campaignId,context.campaignId)));if(!preview||preview.config.kind!=="source-updates"||preview.config.worldId!==worldId)throw worldUnavailable();
  const config=updateConfigSchema.parse(preview.config.config);await lockWorldUsage(tx,userId,context.sourceWorldId,{releaseId:config.releaseId,protectedContent:(await authorizedSourceRelease(tx,userId,config.releaseId)).release.scope==="protected"});
  const plan=await selectedUpdatePlan(tx,userId,worldId,context,config);if(plan.fingerprint!==preview.summary.fingerprint||stableWorldJson(plan.authority)!==stableWorldJson(preview.entitlement))throw new WorldError("Campaign content, dependencies or source authority changed after review. No changes were imported; retain the request and review again.",409);if(plan.issues.length)throw new WorldError("Resolve the reviewed import conflicts and dependencies first. No partial import was retained.",409);
  const lineage=await importContinuityRows(tx,userId,context.contextId,worldId,context.sourceWorldId,context.timelineId,config.releaseId,plan.selectedRows,plan.state.lineage,plan.state.ids,config.decisions);
  for(const row of plan.selectedRows.filter(r=>r.tableName==="@source_rights"))await recordSourceUse(tx,worldId,String(row.payload.id),"campaign-continuity",context.contextId,config.releaseId,"Explicit selective source import; prior attribution and reviewed evidence retained.");
  const after=await continuityUpdateState(tx,context.contextId,worldId,context.timelineId);
  for(const decision of config.decisions.filter(d=>d.decision==="import"))await storeContinuityUnitState(tx,context.contextId,decision.unitKey,config.releaseId,plan.selected.find(u=>u.unitKey===decision.unitKey)!.sourceHash,after.currentState(decision.unitKey));
  await finishWorldContentWrite(tx,userId,worldId,"owner");const [fresh]=await tx.select().from(worldCampaignContinuity).where(eq(worldCampaignContinuity.contextId,context.contextId));
  const result={contextId:context.contextId,worldId,campaignId:context.campaignId,releaseId:config.releaseId,revision:fresh.revision,decisions:config.decisions,conflicts:plan.selected.filter(u=>u.conflict).map(u=>({unitKey:u.unitKey,resolution:config.decisions.find(d=>d.unitKey===u.unitKey)!.decision})),lineage};
  await tx.insert(worldContinuityOperation).values({id:randomUUID(),actorId:userId,campaignId:context.campaignId,contextId:context.contextId,requestId:command.requestId,inputHash:hash,action:"source-updates",result});await lockWorldUsage(tx,userId,context.sourceWorldId,{releaseId:config.releaseId,protectedContent:plan.release.scope==="protected"});await lockContinuityCampaign(tx,userId,context.campaignId,true);return result;
 });
}
export async function sourceUpdateHistory(userId:string,worldId:string,offset=0){z.number().int().min(0).max(100000).parse(offset);return db.transaction(async tx=>{const context=await updateContext(tx,userId,worldId),rows=await tx.select({id:worldContinuityOperation.id,actorId:worldContinuityOperation.actorId,createdAt:worldContinuityOperation.createdAt,result:worldContinuityOperation.result}).from(worldContinuityOperation).where(and(eq(worldContinuityOperation.contextId,context.contextId),eq(worldContinuityOperation.action,"source-updates"))).orderBy(sql`${worldContinuityOperation.createdAt} desc`,worldContinuityOperation.id).limit(51).offset(offset);return{operations:rows.slice(0,50).map(r=>({...r,result:{releaseId:r.result.releaseId,revision:r.result.revision,decisions:r.result.decisions,conflicts:r.result.conflicts}})),hasMore:rows.length>50};});}
