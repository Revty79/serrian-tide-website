import { worldLoreFamilyWhere, requireWorldLoreFamily } from "./world-resource-permissions";
import { loreWorldScope } from "./world-permissions";
import { worldContentEditor, worldOrdinaryContent, worldScopeAllowed, worldProtectedContent, lockWorldForWrite } from "./world-access-service";
import { readStorySource, appendStorySource } from "./story-source-service";
import { worldStorySource } from "@/db/world-story-schema";
import { isAstronomyFamily } from "./astronomy";
import { readAstronomySource, appendAstronomySource } from "./astronomy-source-service";
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldGeography } from "@/db/world-atlas-schema";
import { world } from "@/db/world-schema";
import { worldHistoryHead, worldHistoryVersion } from "@/db/world-timeline-schema";
import { worldStoryVersion as story, worldSkyCycleVersion as skyCycle, worldSkyObservationVersion as skyObservation, worldSkyCalendarLinkVersion as skyCalendarLink, worldCosmicFrameworkVersion as cosmicFramework, worldRealmVersion as realm, worldCelestialVersion as celestial, worldCosmicPrincipleVersion as cosmicPrinciple, worldCosmicConnectionVersion as cosmicConnection, worldOrganizationVersion as organization, worldOrganizationRoleVersion as organizationRole, worldMembershipVersion as membership, worldAssignmentVersion as assignment, worldNetworkVersion as network, worldLoreDisplay as display, worldLorePeriod as period, worldPolityVersion as polity, worldGovernmentVersion as government, worldInstitutionVersion as institution, worldOfficeVersion as office, worldAppointmentVersion as appointment, worldClaimVersion as claim, worldAgreementVersion as agreement, worldConflictVersion as conflictContent, worldLoreIdentity as identity, worldLoreVersion as version, worldLoreHead as head, worldSpeciesVersion as species, worldPeopleVersion as people, worldOriginVersion as origin, worldRelationshipVersion as relationship, worldCultureVersion as culture, worldCivilizationVersion as civilization, worldLanguageVersion as language, worldPopulationVersion as population, worldBeliefVersion as belief, worldTraditionVersion as tradition, worldIndividualVersion as individual, worldIndividualName as individualName, worldRelationshipPeriod as relationshipPeriod, worldLoreGeography as geography, worldLoreParticipant as participant, worldLoreSection as section, worldLoreHistory as history, worldLoreChange as change, worldHistoryVersionEntity as eventLink } from "@/db/world-peoples-schema";
import { worldReadAccess, worldWriteTransaction, WorldError, sourceDatingFor, changeHistoryInTransaction } from "./world-service";
import { selectedTimeline, type HistoryTx } from "./history-version-service";
import { loreCommandSchema, loreInheritance, LORE_LIMIT, type LoreDraft, type LoreRecord, type LoreSummary, type LoreList, type LoreReferences, type LoreFamily } from "./peoples";
import { isCosmologyFamily } from "./cosmology";
import { isOrganizationFamily } from "./organizations";
import { isPoliticalFamily, politicalRelationshipFamilies } from "./politics";
import { entryDraftSchema, type EntryRecord } from "./history";
import type { HistoricalSnapshot } from "./branching-history";
import type { CalendarSource } from "./calendar-dates";
import { resolveHistoryCalendarSource } from "./calendar-evolution-service";
import { ordinaryLoreSource, ordinaryHistorySource, ordinaryLorePinnedSource } from "./ordinary-knowledge";

import {lorePlaces,entityGeographies,entitiesAtPlace,geographicSourceReview} from "./peoples-geography-service";

const unavailable = () => new WorldError("This World record or historical source is unavailable.",404);
const conflict = () => new WorldError("A newer version was saved in another tab. Your draft is retained. Load the latest record before saving again.",409);
const name = display.name;
function metadata(tx:HistoryTx,worldId:string,timelineId:string,ordinary=false) {
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return tx.select({id:head.entityId,family:version.family,name,revision:head.revision,versionId:head.versionId,mode:head.mode,archived:version.archived,time:version.time,sourceRevision:head.sourceRevision,sourceTimelineId:head.sourceTimelineId,classification:ordinary?sql<string>`case when ${display.protectedFields} ? 'classification' then '' else ${display.classification} end`:display.classification,searchNames:ordinary?sql<string>`concat_ws(' ',case when not (${display.protectedFields} ? 'aliases') then ${display.aliases} end,case when not (${display.protectedFields} ? 'titles') then ${display.titles} end,(select string_agg(n.name,' ') from world_individual_name n where n.version_id=${version.id} and not n.protected))`:sql<string>`concat_ws(' ',${display.aliases},${display.titles},(select string_agg(n.name,' ') from world_individual_name n where n.version_id=${version.id}))`})
    .from(head).innerJoin(version,eq(version.id,head.versionId)).innerJoin(display,eq(display.versionId,version.id))
    .where(and(eq(head.worldId,worldId),eq(head.timelineId,timelineId),worldLoreFamilyWhere(worldId,version.family),ordinary?ordinaryLoreSource(worldId,timelineId,sql`${version.id}`):undefined)).orderBy(asc(head.entityId)).limit(LORE_LIMIT+1);
}
async function summaries(tx:HistoryTx,worldId:string,timelineId:string,ordinary=false):Promise<LoreSummary[]> {
  const rows=await metadata(tx,worldId,timelineId,ordinary);if(rows.length>LORE_LIMIT)throw new WorldError("This timeline exceeds its retained entity limit.",400);
  const timeline=await selectedTimeline(tx,worldId,timelineId);
  const parents=!ordinary&&timeline.parentId?await tx.select({entityId:head.entityId,versionId:head.versionId,revision:head.revision}).from(head).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(head.worldId,worldId),eq(head.timelineId,timeline.parentId),worldLoreFamilyWhere(worldId,version.family))).limit(LORE_LIMIT+1):[];
  const byId=new Map(parents.map(p=>[p.entityId,p]));
  return rows.map(row=>({...row,parentVersionId:byId.get(row.id)?.versionId??null,parentRevision:byId.get(row.id)?.revision??null}));
}
function clientSummary({searchNames:_,classification,...row}:LoreSummary):LoreSummary {void _;return {...row,...classification?{classification:classification.slice(0,160)}:{}};}
export async function listPeoples(userId:string,worldId:string,timelineId:string,review=false,ordinary=false,query="",offset=0,family?:LoreFamily,category="",lifecycle="",group=""):Promise<LoreList> {
  const parent=await worldReadAccess(userId,worldId,review,"shell");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(async tx=>{const timeline=await selectedTimeline(tx,worldId,timelineId);const all=await summaries(tx,worldId,timeline.id,ordinary);const filtered=all.filter(row=>(!group||(group==="politics"?isPoliticalFamily(row.family):group==="organizations"?isOrganizationFamily(row.family):group==="cosmology"?(isCosmologyFamily(row.family)||isAstronomyFamily(row.family)):group==="stories"?row.family==="story":true))&&(!family||row.family===family)&&`${row.name} ${row.family} ${row.searchNames??""}`.toLowerCase().includes(query.toLowerCase())&&(!category||(row.classification??"").toLowerCase().includes(category.toLowerCase()))&&(!lifecycle||row.archived===(lifecycle==="archived")));return {records:filtered.slice(offset,offset+100).map(clientSummary),hasMore:filtered.length>offset+100,canEdit:!review&&worldContentEditor(parent,userId)&&!parent.archivedAt&&!timeline.archivedAt,timelineName:timeline.name};},{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function peoplesReferences(userId:string,worldId:string,timelineId:string,review=false,ordinary=false):Promise<LoreReferences> {
  await worldReadAccess(userId,worldId,review,"shell");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(tx=>peoplesReferencesInTransaction(tx,worldId,timelineId,ordinary),{isolationLevel:"repeatable read",accessMode:"read only"});
}
export async function peoplesReferencesInTransaction(tx:HistoryTx,worldId:string,timelineId:string,ordinary=false):Promise<LoreReferences>{
  ordinary=worldOrdinaryContent(worldId,ordinary);
  const timeline=await selectedTimeline(tx,worldId,timelineId),rows=await summaries(tx,worldId,timelineId,ordinary);
    const historyRows=worldScopeAllowed(worldId,"history")?await tx.select({entityId:worldHistoryHead.entityId,versionId:worldHistoryVersion.id,name:sql<string>`coalesce(${worldHistoryVersion.payload}->>'title',${worldHistoryVersion.payload}->>'name')`,kind:sql<"entry"|"era">`case when ${worldHistoryVersion.entryId} is null then 'era' else 'entry' end`,archived:sql<boolean>`coalesce((${worldHistoryVersion.payload}->>'archived')::boolean,false)`}).from(worldHistoryHead).innerJoin(worldHistoryVersion,eq(worldHistoryVersion.id,worldHistoryHead.versionId)).where(and(eq(worldHistoryHead.worldId,worldId),eq(worldHistoryHead.timelineId,timeline.id),inArray(worldHistoryHead.mode,["authored","inherited","partial","interpretation"]),ordinary?ordinaryHistorySource(worldId,timelineId,sql`${worldHistoryVersion.id}`):undefined)).limit(5000):[];
    const available=rows.filter(row=>row.mode!=="pending"&&row.mode!=="excluded");
    const tables=[species,people,culture,language,population,belief,individual,realm,celestial,cosmicFramework,cosmicPrinciple,story];
    const ids=available.map(row=>row.versionId);
    const descriptions=ids.length?(await tx.execute<{version_id:string;description:string}>(sql.join(tables.map(table=>sql`select ${table.versionId} as version_id, case when ${ordinary} and ${display.protectedFields} ? 'description' then '' else left(${table.description},160) end as description from ${table} join ${display} on ${display.versionId}=${table.versionId} where ${inArray(table.versionId,ids)}`),sql` union all `))).rows:[];
    const byVersion=new Map(descriptions.map(row=>[row.version_id,row.description]));
    return {places:await lorePlaces(tx,worldId,ordinary),entities:available.map(({id,name,family,archived,versionId,revision})=>({id,name,family,archived,...family==="story"?{versionId,revision}:{},...byVersion.get(versionId)?{description:byVersion.get(versionId)}:{}})),history:historyRows,parent:!ordinary&&timeline.parentId?(await summaries(tx,worldId,timeline.parentId,ordinary)).filter(p=>!rows.some(r=>r.id===p.id)).map(clientSummary):[]};

}
function calendarDraft(source:CalendarSource|null) { if(!source)return undefined;const start={versionId:source.start.versionId,revision:source.start.revision,date:source.start.date};return source.kind==="window"||source.kind==="duration"?{kind:source.kind,start,end:{versionId:source.end!.versionId,revision:source.end!.revision,date:source.end!.date}}:{kind:source.kind,start}; }
export function milestoneDraft(record:EntryRecord&{sourceEventType?:string}) { const eventType="sourceEventType"in record?record.sourceEventType:record.eventType;return entryDraftSchema.parse({...eventType?{eventType}:{},...record.prominence?{prominence:record.prominence}:{},title:record.title,account:record.account,notes:worldProtectedContent(record.worldId)?record.notes:"",visibility:record.visibility??"ordinary",time:record.time,accuracy:record.accuracy,narrative:record.narrative,eraIds:record.eraIds,datingSystemId:record.datingSystemId,datingSystemRevision:record.datingSystemRevision??record.sourceDating?.revision,calendarDate:calendarDraft(record.calendarSource??null)}); }
export async function entityMilestones(tx:HistoryTx,worldId:string,timelineId:string,loreId:string,ordinary=false) {
  ordinary=worldOrdinaryContent(worldId,ordinary);
  if(!worldScopeAllowed(worldId,"history"))return [];
  const rows=await tx.select({payload:worldHistoryVersion.payload,revision:worldHistoryHead.revision,eventType:eventLink.eventType,targets:sql<{id:string;kind:"lore"|"geography"}[]>`coalesce((select jsonb_agg(jsonb_build_object('id',l.target_id,'kind',case when l.lore_id is null then 'geography' else 'lore' end)) from world_history_version_entity l where l.version_id=${worldHistoryVersion.id} and l.target_id<>${loreId}),'[]'::jsonb)`}).from(eventLink).innerJoin(worldHistoryHead,and(eq(worldHistoryHead.versionId,eventLink.versionId),eq(worldHistoryHead.timelineId,timelineId))).innerJoin(worldHistoryVersion,eq(worldHistoryVersion.id,worldHistoryHead.versionId)).where(and(eq(eventLink.worldId,worldId),eq(eventLink.loreId,loreId),inArray(worldHistoryHead.mode,["authored","inherited","partial","interpretation"]),ordinary?ordinaryHistorySource(worldId,timelineId,sql`${worldHistoryVersion.id}`):undefined)).limit(41);
  if(rows.length>40)throw new WorldError("This entity exceeds its supported 40 milestones.",400);
  return rows.map(row=>({...row.payload as EntryRecord,...(ordinary?{notes:""}:{}),revision:row.revision,eventType:row.eventType,targets:row.targets,sourceEventType:(row.payload as EntryRecord).eventType??""}));
}
async function detail(tx:HistoryTx,worldId:string,timelineId:string,id:string,ordinary=false,pinned?:{versionId:string;revision:number}):Promise<LoreRecord> {
  ordinary=worldOrdinaryContent(worldId,ordinary);
  const rows=await summaries(tx,worldId,timelineId,ordinary);let summary=rows.find(row=>row.id===id);if(pinned){const [source]=await tx.select({v:version,name:display.name}).from(version).innerJoin(display,eq(display.versionId,version.id)).where(and(eq(version.id,pinned.versionId),eq(version.worldId,worldId),eq(version.entityId,id)));if(!source)throw unavailable();summary={id,family:source.v.family,name:source.name,revision:pinned.revision,versionId:source.v.id,mode:"authored",archived:source.v.archived,time:source.v.time,sourceRevision:null,parentVersionId:null,parentRevision:null};}if(!summary)throw unavailable();requireWorldLoreFamily(worldId,summary.family);
  const [v]=await tx.select().from(version).where(eq(version.id,summary.versionId));
  const [typed]=summary.family==="story"?await tx.select().from(story).where(eq(story.versionId,v.id)):summary.family==="species"?await tx.select().from(species).where(eq(species.versionId,v.id)):summary.family==="people"?await tx.select().from(people).where(eq(people.versionId,v.id)):summary.family==="origin"?await tx.select().from(origin).where(eq(origin.versionId,v.id)):summary.family==="relationship"?await tx.select().from(relationship).where(eq(relationship.versionId,v.id)):summary.family==="culture"?await tx.select().from(culture).where(eq(culture.versionId,v.id)):summary.family==="civilization"?await tx.select().from(civilization).where(eq(civilization.versionId,v.id)):summary.family==="language"?await tx.select().from(language).where(eq(language.versionId,v.id)):summary.family==="population"?await tx.select().from(population).where(eq(population.versionId,v.id)):summary.family==="belief"?await tx.select().from(belief).where(eq(belief.versionId,v.id)):summary.family==="tradition"?await tx.select().from(tradition).where(eq(tradition.versionId,v.id)):summary.family==="individual"?await tx.select().from(individual).where(eq(individual.versionId,v.id)):summary.family==="polity"?await tx.select().from(polity).where(eq(polity.versionId,v.id)):summary.family==="government"?await tx.select().from(government).where(eq(government.versionId,v.id)):summary.family==="institution"?await tx.select().from(institution).where(eq(institution.versionId,v.id)):summary.family==="office"?await tx.select().from(office).where(eq(office.versionId,v.id)):summary.family==="appointment"?await tx.select().from(appointment).where(eq(appointment.versionId,v.id)):summary.family==="claim"?await tx.select().from(claim).where(eq(claim.versionId,v.id)):summary.family==="agreement"?await tx.select().from(agreement).where(eq(agreement.versionId,v.id)):summary.family==="conflict"?await tx.select().from(conflictContent).where(eq(conflictContent.versionId,v.id)):summary.family==="organization"?await tx.select().from(organization).where(eq(organization.versionId,v.id)):summary.family==="organizationRole"?await tx.select().from(organizationRole).where(eq(organizationRole.versionId,v.id)):summary.family==="membership"?await tx.select().from(membership).where(eq(membership.versionId,v.id)):summary.family==="assignment"?await tx.select().from(assignment).where(eq(assignment.versionId,v.id)):summary.family==="network"?await tx.select().from(network).where(eq(network.versionId,v.id)):summary.family==="cosmicFramework"?await tx.select().from(cosmicFramework).where(eq(cosmicFramework.versionId,v.id)):summary.family==="realm"?await tx.select().from(realm).where(eq(realm.versionId,v.id)):summary.family==="celestial"?await tx.select().from(celestial).where(eq(celestial.versionId,v.id)):summary.family==="cosmicPrinciple"?await tx.select().from(cosmicPrinciple).where(eq(cosmicPrinciple.versionId,v.id)):summary.family==="cosmicConnection"?await tx.select().from(cosmicConnection).where(eq(cosmicConnection.versionId,v.id)):summary.family==="skyCycle"?await tx.select().from(skyCycle).where(eq(skyCycle.versionId,v.id)):summary.family==="skyObservation"?await tx.select().from(skyObservation).where(eq(skyObservation.versionId,v.id)):await tx.select().from(skyCalendarLink).where(eq(skyCalendarLink.versionId,v.id));
  if(!typed)throw unavailable();
  const {versionId:_,worldId:__,family:___,name:recordName,description,...storedFields}=typed;void _;void __;void ___;
  const protectedFields="protectedFields" in storedFields?storedFields.protectedFields as string[]:[];
  const fields=Object.fromEntries(Object.entries(storedFields).filter(([key])=>key!=="protectedFields"&&(!ordinary||!protectedFields.includes(key)))) as Record<string,string>;
  const nameAccounts=await tx.select({id:individualName.id,name:individualName.name,kind:individualName.kind,meaning:individualName.meaning,perspective:individualName.perspective,time:individualName.time,protected:individualName.protected}).from(individualName).where(and(eq(individualName.versionId,v.id),ordinary?eq(individualName.protected,false):undefined)).orderBy(asc(individualName.position));
  const relationshipPeriods=await tx.select({id:relationshipPeriod.id,label:relationshipPeriod.label,status:relationshipPeriod.status,account:relationshipPeriod.account,perspective:relationshipPeriod.perspective,beginning:relationshipPeriod.beginning,ending:relationshipPeriod.ending,protected:relationshipPeriod.protected}).from(relationshipPeriod).where(and(eq(relationshipPeriod.versionId,v.id),ordinary?eq(relationshipPeriod.protected,false):undefined)).orderBy(asc(relationshipPeriod.position));
  const periods=await tx.select({id:period.id,label:period.label,status:period.status,account:period.account,perspective:period.perspective,beginning:period.beginning,ending:period.ending,protected:period.protected}).from(period).where(and(eq(period.versionId,v.id),ordinary?eq(period.protected,false):undefined)).orderBy(asc(period.position));
  const visible=new Map(rows.map(row=>[row.id,row]));
  const participants=(await tx.select().from(participant).where(eq(participant.versionId,v.id)).orderBy(asc(participant.position))).filter(p=>(!p.targetId||visible.has(p.targetId))&&(!ordinary||!p.protected)).map(p=>({targetId:p.targetId,authoredReference:p.authoredReference,role:p.role,account:p.account,...p.protected?{protected:true}:{},family:p.targetId?visible.get(p.targetId)?.family:undefined,name:p.targetId?visible.get(p.targetId)?.name??"Retained unavailable reference":p.authoredReference,unavailable:!!p.targetId&&(!visible.has(p.targetId)||visible.get(p.targetId)!.archived||["pending","excluded"].includes(visible.get(p.targetId)!.mode))}));
  const sections=await tx.select({id:section.id,title:section.title,body:section.body,protected:section.protected}).from(section).where(and(eq(section.versionId,v.id),ordinary?eq(section.protected,false):undefined)).orderBy(asc(section.position));
  const historyRows=worldScopeAllowed(worldId,"history")?await tx.select({entityId:history.entityId,versionId:history.historyVersionId,name:sql<string>`coalesce(${worldHistoryVersion.payload}->>'title',${worldHistoryVersion.payload}->>'name')`}).from(history).innerJoin(worldHistoryVersion,eq(worldHistoryVersion.id,history.historyVersionId)).where(and(eq(history.versionId,v.id),ordinary?ordinaryHistorySource(worldId,timelineId,sql`${worldHistoryVersion.id}`):undefined)):[];
  const inbound=await tx.selectDistinct({id:head.entityId}).from(participant).innerJoin(head,and(eq(head.versionId,participant.versionId),eq(head.timelineId,timelineId))).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(participant.targetId,id),eq(participant.worldId,worldId),inArray(head.mode,["authored","inherited","interpretation"]),ordinary?eq(participant.protected,false):undefined,ordinary?ordinaryLoreSource(worldId,timelineId,sql`${version.id}`):undefined)).orderBy(asc(head.entityId)).limit(100);
  const retellings=await tx.selectDistinct({id:head.entityId}).from(worldStorySource).innerJoin(head,and(eq(head.versionId,worldStorySource.versionId),eq(head.timelineId,timelineId))).where(and(eq(worldStorySource.worldId,worldId),eq(worldStorySource.entityId,id)));const relatedIds=new Set([...inbound,...retellings].map(r=>r.id));const related=rows.filter(row=>relatedIds.has(row.id)&&row.id!==id&&row.mode!=="pending"&&row.mode!=="excluded").slice(0,100);
  const geographies=await entityGeographies(tx,worldId,v.id,ordinary);
  const milestones=pinned?[]:await entityMilestones(tx,worldId,timelineId,id,ordinary);
  const {sources:skySources,...astronomy}=isAstronomyFamily(summary.family)?await readAstronomySource(tx,worldId,v.id):{sources:undefined};
  const {sources:storySources,...narrativeStory}=summary.family==="story"?await readStorySource(tx,worldId,timelineId,v.id):{sources:undefined};
  const draft:LoreDraft={...astronomy,...narrativeStory,family:summary.family,name:recordName,description:ordinary&&protectedFields.includes("description")?"":description,fields,...summary.family==="individual"?{protectedFields:ordinary?[]:protectedFields,nameAccounts}:{},...summary.family==="relationship"?{relationshipPeriods}:{},...(isPoliticalFamily(summary.family)||isOrganizationFamily(summary.family)||isCosmologyFamily(summary.family)||isAstronomyFamily(summary.family)||summary.family==="story")?{periods,protectedFields:ordinary?[]:protectedFields}:{},time:v.time,accuracy:v.accuracy as LoreDraft["accuracy"],narrative:v.narrative,visibility:v.visibility,privateNotes:ordinary?"":v.privateNotes,geographies:geographies.map(({name:_,destinationName:__,unavailable:___,...g})=>{void _;void __;void ___;return g;}),participants:participants.map(({targetId,authoredReference,role,account,protected:secret})=>({targetId,authoredReference,role,account,...secret?{protected:true}:{}})),historyRefs:historyRows.map(({entityId,versionId})=>({entityId,versionId})),sections,datingSystemId:worldScopeAllowed(worldId,"timekeeping")?v.datingSystemId:null,datingSystemRevision:worldScopeAllowed(worldId,"timekeeping")?v.sourceDating?.revision:undefined,calendarDate:worldScopeAllowed(worldId,"timekeeping")?calendarDraft(v.calendarSource):undefined,milestones:milestones.filter(m=>!m.archived).map(m=>({entryId:m.id,revision:m.revision,eventType:m.eventType,draft:milestoneDraft(m),...m.targets.length?{targets:m.targets}:{}}))};
  return {...clientSummary(summary),draft,...storySources?{storySources}:{},...skySources?{skySources}:{},geographies,participants,historyNames:historyRows,related:related.map(clientSummary),milestoneRecords:milestones,sourceDating:worldScopeAllowed(worldId,"timekeeping")?v.sourceDating:null,calendarSource:worldScopeAllowed(worldId,"timekeeping")?v.calendarSource:null,authorId:v.authorId,createdAt:v.createdAt.toISOString()};
}
export async function getPeople(userId:string,worldId:string,timelineId:string,id:string,review=false,ordinary=false,versionId?:string) {
  await worldReadAccess(userId,worldId,review,"shell");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(async tx=>{
    await selectedTimeline(tx,worldId,timelineId);
    if(!versionId)return detail(tx,worldId,timelineId,id,ordinary);
    const [effective]=await tx.select().from(head).where(and(eq(head.worldId,worldId),eq(head.timelineId,timelineId),eq(head.entityId,id),inArray(head.mode,["authored","inherited","interpretation"])));
    if(!effective)throw unavailable();
    const [pin]=await tx.select().from(version).where(and(eq(version.id,versionId),eq(version.worldId,worldId),eq(version.entityId,id),sql`(${version.id}=${effective.versionId} or ${version.id}=${effective.sourceVersionId} or exists(select 1 from world_lore_change c where c.world_id=${worldId} and c.timeline_id=${timelineId} and c.entity_id=${id} and c.version_id=${versionId}) or exists(select 1 from world_link_head h join world_link_version l on l.id=h.version_id where h.world_id=${worldId} and h.timeline_id=${timelineId} and h.mode<>'excluded' and not l.archived and l.lore_id=${id} and l.lore_version_id=${versionId}))`,ordinary?ordinaryLorePinnedSource(worldId,timelineId,sql`${versionId}`):undefined));
    if(!pin)throw unavailable();
    const [receipt]=await tx.select({revision:change.revision}).from(change).where(and(eq(change.worldId,worldId),eq(change.timelineId,timelineId),eq(change.entityId,id),eq(change.versionId,versionId))).limit(1);
    const result=await detail(tx,worldId,timelineId,id,ordinary,{versionId,revision:receipt?.revision??(effective.versionId===versionId?effective.revision:effective.sourceRevision??1)});
    return {...result,mode:effective.mode};
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}

export async function pinnedStorySource(userId:string,worldId:string,timelineId:string,ownerId:string,sourceVersionId:string,review=false,ordinary=false) {
  await worldReadAccess(userId,worldId,review,"shell");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(async tx=>{
    const owner=await detail(tx,worldId,timelineId,ownerId,ordinary);
    const link=owner.draft.storySources?.find(s=>s.versionId===sourceVersionId);
    if(!link)throw unavailable();
    // Bind the exact pin: the privacy graph has its own lore-version scope,
    // which would shadow this table name in a correlated column expression.
    if(ordinary){const [safe]=await tx.select({id:version.id}).from(version).where(and(eq(version.id,sourceVersionId),ordinaryLorePinnedSource(worldId,timelineId,sql`${sourceVersionId}`)));if(!safe)throw unavailable();}
    return detail(tx,worldId,timelineId,link.entityId,ordinary,{versionId:sourceVersionId,revision:link.revision});
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}

async function appendVersion(tx:HistoryTx,userId:string,worldId:string,timelineId:string,entityId:string,draft:LoreDraft,previous?:LoreRecord,archived=false) {
  const retained=new Set(previous?.draft.participants.map(p=>p.targetId).filter(Boolean));const ids=[...new Set(draft.participants.flatMap(p=>p.targetId?[p.targetId]:[]))];
  const matches=ids.length?await tx.select({id:head.entityId,mode:head.mode,archived:version.archived}).from(head).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(head.worldId,worldId),eq(head.timelineId,timelineId),inArray(head.entityId,ids))):[];
  if(ids.some(id=>!matches.some(m=>m.id===id&&(retained.has(id)||(!m.archived&&m.mode!=="pending"&&m.mode!=="excluded")))))throw new WorldError("Choose available participants in this World and timeline. Existing references may be retained.",400);
  if(draft.historyRefs.length){
    const sources=await tx.select({id:worldHistoryVersion.id,entityId:worldHistoryVersion.entityId}).from(worldHistoryVersion).where(and(eq(worldHistoryVersion.worldId,worldId),inArray(worldHistoryVersion.id,draft.historyRefs.map(r=>r.versionId))));
    const current=await tx.select({entityId:worldHistoryHead.entityId,versionId:worldHistoryHead.versionId}).from(worldHistoryHead).where(and(eq(worldHistoryHead.worldId,worldId),eq(worldHistoryHead.timelineId,timelineId),inArray(worldHistoryHead.entityId,draft.historyRefs.map(r=>r.entityId)),inArray(worldHistoryHead.mode,["authored","inherited","partial","interpretation"])));
    for(const ref of draft.historyRefs){if(!sources.some(r=>r.id===ref.versionId&&r.entityId===ref.entityId))throw unavailable();if(!previous?.draft.historyRefs.some(r=>r.entityId===ref.entityId&&r.versionId===ref.versionId)&&!current.some(r=>r.entityId===ref.entityId&&r.versionId===ref.versionId))throw conflict();}
  }
  const placeIds=[...new Set(draft.geographies.flatMap(g=>[g.geographyId,...g.destinationId?[g.destinationId]:[]]))];
  const retainedPlaces=new Set(previous?.draft.geographies.flatMap(g=>[g.geographyId,...g.destinationId?[g.destinationId]:[]])??[]);
  const availablePlaces=await lorePlaces(tx,worldId,false,placeIds);
  if(placeIds.some(id=>!availablePlaces.some(p=>p.id===id&&(!p.archived||retainedPlaces.has(id)))))throw new WorldError("Choose places from this World. Existing archived references may be retained.",400);
  const years=draft.time.kind==="undated"?[]:"year"in draft.time?[draft.time.year]:[draft.time.startYear,draft.time.endYear];
  const source=await sourceDatingFor(tx,worldId,draft.datingSystemId,draft.datingSystemRevision,years,previous?{datingSystemId:previous.draft.datingSystemId??null,sourceDating:previous.sourceDating}:undefined);
  const calendarSource=await resolveHistoryCalendarSource(tx,worldId,draft.calendarDate,previous?.calendarSource);
  const versionId=randomUUID();await tx.insert(version).values({id:versionId,worldId,entityId,family:draft.family,timelineId,authorId:userId,archived,time:draft.time,accuracy:draft.accuracy,narrative:draft.narrative,visibility:draft.visibility,privateNotes:draft.privateNotes,...source,calendarSource,startVersionId:calendarSource?.start.versionId??null,endVersionId:calendarSource?.end?.versionId??null});
  const keys={versionId,worldId,name:draft.name,description:draft.description};
  if(draft.family==="story")await tx.insert(story).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="species")await tx.insert(species).values({...keys,...draft.fields});else if(draft.family==="people")await tx.insert(people).values({...keys,...draft.fields});else if(draft.family==="origin")await tx.insert(origin).values({...keys,...draft.fields});else if(draft.family==="relationship")await tx.insert(relationship).values({...keys,...draft.fields});else if(draft.family==="culture")await tx.insert(culture).values({...keys,...draft.fields});else if(draft.family==="civilization")await tx.insert(civilization).values({...keys,...draft.fields});else if(draft.family==="language")await tx.insert(language).values({...keys,...draft.fields});else if(draft.family==="population")await tx.insert(population).values({...keys,...draft.fields});else if(draft.family==="belief")await tx.insert(belief).values({...keys,...draft.fields});else if(draft.family==="tradition")await tx.insert(tradition).values({...keys,...draft.fields});else if(draft.family==="individual")await tx.insert(individual).values({...keys,...draft.fields,protectedFields:draft.protectedFields??["privateReputation"]});else if(draft.family==="polity")await tx.insert(polity).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="government")await tx.insert(government).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="institution")await tx.insert(institution).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="office")await tx.insert(office).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="appointment")await tx.insert(appointment).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="claim")await tx.insert(claim).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="agreement")await tx.insert(agreement).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="conflict")await tx.insert(conflictContent).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="organization")await tx.insert(organization).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="organizationRole")await tx.insert(organizationRole).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="membership")await tx.insert(membership).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="assignment")await tx.insert(assignment).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="network")await tx.insert(network).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="cosmicFramework")await tx.insert(cosmicFramework).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="realm")await tx.insert(realm).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="celestial")await tx.insert(celestial).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="cosmicPrinciple")await tx.insert(cosmicPrinciple).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="cosmicConnection")await tx.insert(cosmicConnection).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="skyCycle")await tx.insert(skyCycle).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else if(draft.family==="skyObservation")await tx.insert(skyObservation).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});else await tx.insert(skyCalendarLink).values({...keys,...draft.fields,protectedFields:draft.protectedFields??[]});
  if(draft.family==="story")await appendStorySource(tx,worldId,timelineId,versionId,draft,previous);
  if(isAstronomyFamily(draft.family))await appendAstronomySource(tx,worldId,versionId,draft,previous);
  if(draft.periods?.length)await tx.insert(period).values(draft.periods.map((p,position)=>({...p,family:draft.family,position,versionId,worldId})));
  if(draft.nameAccounts?.length)await tx.insert(individualName).values(draft.nameAccounts.map((n,position)=>({...n,position,versionId,worldId})));
  if(draft.relationshipPeriods?.length)await tx.insert(relationshipPeriod).values(draft.relationshipPeriods.map((p,position)=>({...p,position,versionId,worldId})));
  if(draft.geographies.length)await tx.insert(geography).values(draft.geographies.map((g,position)=>({...g,versionId,worldId,position})));
  if(draft.participants.length)await tx.insert(participant).values(draft.participants.map((p,position)=>({...p,versionId,worldId,position})));
  if(draft.sections.length)await tx.insert(section).values(draft.sections.map((s,position)=>({...s,versionId,worldId,position})));
  if(draft.historyRefs.length)await tx.insert(history).values(draft.historyRefs.map(r=>({versionId,worldId,entityId:r.entityId,historyVersionId:r.versionId})));
  return versionId;
}
async function audit(tx:HistoryTx,userId:string,action:string,row:typeof head.$inferInsert) { await tx.insert(change).values({worldId:row.worldId,timelineId:row.timelineId,entityId:row.entityId,versionId:row.versionId,revision:row.revision,actorId:userId,action}); }
async function personalAndGeographicReview(tx:HistoryTx,versionIds:string[],divergence:number) {
  const review=await geographicSourceReview(tx,versionIds,divergence);
  if(versionIds.length){const rows=await tx.select({id:version.id}).from(version).where(and(inArray(version.id,versionIds),sql`${version.family} in ('individual','polity','government','institution','office','appointment','claim','agreement','conflict','organization','organizationRole','membership','assignment','network','cosmicFramework','realm','celestial','cosmicPrinciple','cosmicConnection','skyCycle','skyObservation','skyCalendarLink','story') or exists(select 1 from world_relationship_period p where p.version_id=${version.id}) or exists(select 1 from world_lore_participant p join world_lore_identity i on i.id=p.target_id and i.world_id=p.world_id where p.version_id=${version.id} and i.family='individual')`));for(const row of rows)review.add(row.id);}
  return review;
}
export async function inheritPeoples(tx:HistoryTx,userId:string,worldId:string,parentId:string,timelineId:string,divergence:number) {
  const sources=await tx.select({h:head,v:version}).from(head).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(head.worldId,worldId),eq(head.timelineId,parentId))).limit(LORE_LIMIT+1);if(sources.length>LORE_LIMIT)throw new WorldError("The parent exceeds the supported entity limit.",400);
  const reviewSources=await personalAndGeographicReview(tx,sources.map(({v})=>v.id),divergence);
  const pins=sources.map(({h,v})=>({worldId,timelineId,entityId:h.entityId,versionId:v.id,revision:1,mode:h.mode==="pending"||h.mode==="excluded"?h.mode:(loreInheritance(v.time,v.archived,v.narrative,divergence)==="inherited"&&reviewSources.has(v.id)?"pending":loreInheritance(v.time,v.archived,v.narrative,divergence)),sourceTimelineId:parentId,sourceVersionId:v.id,sourceRevision:h.revision}));
  if(pins.length){await tx.insert(head).values(pins);await tx.insert(change).values(pins.map(row=>({worldId:row.worldId,timelineId:row.timelineId,entityId:row.entityId,versionId:row.versionId,revision:row.revision,actorId:userId,action:"inherit"})));}
}
const loreContentTables={species,people,origin,relationship,culture,civilization,language,population,belief,tradition,individual,polity,government,institution,office,appointment,claim,agreement,conflict:conflictContent,organization,organizationRole,membership,assignment,network,cosmicFramework,realm,celestial,cosmicPrinciple,cosmicConnection,skyCycle,skyObservation,skyCalendarLink,story};
async function retainProtectedLoreFields(tx:HistoryTx,draft:LoreDraft,previous:LoreRecord){
 const table=loreContentTables[draft.family],row=(await tx.execute<{retained:Record<string,unknown>}>(sql`select to_jsonb(t) retained from ${table} t where t.version_id=${previous.versionId}`)).rows[0]?.retained;
 if(!row)throw unavailable();
 const fields=Array.isArray(row.protected_fields)?row.protected_fields as string[]:[];
 for(const key of fields){const stored=row[key.replace(/[A-Z]/g,letter=>"_"+letter.toLowerCase())],before=typeof stored==="string"?stored:"",incoming=key==="description"?draft.description:draft.fields[key];if(incoming&&incoming!==before)throw new WorldError("This field is protected by its creator. Other permitted fields can be saved; the original protected value is retained.",403);if(key==="description")draft.description=before;else draft.fields[key]=before;}
 if(fields.length)draft.protectedFields=fields;
}
async function validateCollaboratorLoreDraft(tx:HistoryTx,userId:string,worldId:string,timelineId:string,draft:LoreDraft,previous?:LoreRecord){
  if(previous){
    const [source]=await tx.select().from(version).where(eq(version.id,previous.versionId));
    const [{blocked}]= (await tx.execute<{blocked:boolean}>(sql`select (
      (${!worldProtectedContent(worldId)} and (${version.visibility}='protected' or exists(select 1 from world_lore_section x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_lore_participant x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_lore_geography x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_individual_name x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_relationship_period x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_lore_period x where x.version_id=${version.id} and x.protected)))
      or exists(select 1 from world_lore_participant x join world_lore_identity i on i.id=x.target_id and i.world_id=x.world_id where x.version_id=${version.id} and not (${worldLoreFamilyWhere(worldId,sql`i.family`)}))
      or (${!worldProtectedContent(worldId)} and (exists(select 1 from world_story_context x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_story_source x where x.version_id=${version.id} and x.protected) or exists(select 1 from world_sky_calendar_binding x where x.version_id=${version.id} and x.protected)))
      or (${!worldScopeAllowed(worldId,"history")} and (exists(select 1 from world_lore_history x where x.version_id=${version.id}) or exists(select 1 from world_history_version_entity x where x.lore_id=${version.entityId})))
      or (${!worldScopeAllowed(worldId,"settlements")} and exists(select 1 from world_lore_geography x where x.version_id=${version.id}))
      or (${!worldScopeAllowed(worldId,"timekeeping")} and (${version.datingSystemId} is not null or ${version.calendarSource} is not null or exists(select 1 from world_sky_rule x where x.version_id=${version.id} and x.anchor_source is not null) or exists(select 1 from world_sky_calendar_binding x where x.version_id=${version.id})))
    ) blocked from ${version} where ${version.id}=${previous.versionId}`)).rows;
    if(blocked)throw new WorldError("This record includes protected or linked sections outside your editing permission. Ask the owner to include those sections; its source and your draft are retained.",403);
    if(source&&!worldProtectedContent(worldId))previous.draft.privateNotes=source.privateNotes;
  }
  if(!worldProtectedContent(worldId)){
    if(draft.visibility==="protected"||draft.privateNotes||draft.protectedFields?.some(key=>key==="description"?!!draft.description:!!draft.fields[key])||draft.sections.some(s=>s.protected)||draft.participants.some(p=>p.protected)||draft.geographies.some(g=>g.protected)||draft.nameAccounts?.some(n=>n.protected)||draft.relationshipPeriods?.some(p=>p.protected)||draft.periods?.some(p=>p.protected)||draft.storyContext?.protected||draft.storySources?.some(p=>p.protected)||draft.calendarBindings?.some(p=>p.protected))throw new WorldError("Protected content needs the owner's explicit permission. Your draft is retained.",403);
    if(previous){
      const old=previous.draft;
      if(old.visibility==="protected"||old.protectedFields?.length||old.sections.some(s=>s.protected)||old.participants.some(p=>p.protected)||old.geographies.some(g=>g.protected)||old.nameAccounts?.some(n=>n.protected)||old.relationshipPeriods?.some(p=>p.protected)||old.periods?.some(p=>p.protected)||old.storyContext?.protected||old.storySources?.some(p=>p.protected)||old.calendarBindings?.some(p=>p.protected))throw new WorldError("This record includes protected details. Ask its owner for permission before changing it; the original source is retained.",403);
      draft.privateNotes=old.privateNotes;
      await retainProtectedLoreFields(tx,draft,previous);
    }
  }
  const refs=await peoplesReferencesInTransaction(tx,worldId,timelineId,worldOrdinaryContent(worldId));
  const retained=previous?.draft;
  // Validate the bounded actual selection, not the first page of a directory.
  // A later alphabetical place remains valid under the same scope/privacy guard.
  const selectedPlaceIds=[...new Set(draft.geographies.flatMap(g=>[g.geographyId,...g.destinationId?[g.destinationId]:[]]))],selectedPlaces=await lorePlaces(tx,worldId,worldOrdinaryContent(worldId),selectedPlaceIds);
  if(draft.participants.some(p=>p.targetId&&!refs.entities.some(e=>e.id===p.targetId))||draft.historyRefs.some(h=>!refs.history.some(e=>e.entityId===h.entityId&&e.versionId===h.versionId))||draft.geographies.some(g=>!selectedPlaces.some(p=>p.id===g.geographyId)||g.destinationId&&!selectedPlaces.some(p=>p.id===g.destinationId)))throw new WorldError("A linked record is outside your current World permission. The original source and draft are retained.",403);
  if(!worldScopeAllowed(worldId,"history")){
    if(draft.milestones.length||draft.historyRefs.length)throw new WorldError("Changing historical links requires History access.",403);
    draft.milestones=retained?.milestones??[];draft.historyRefs=retained?.historyRefs??[];
  }else if(draft.milestones.length)await lockWorldForWrite(tx,userId,worldId,"history");
  if(!worldScopeAllowed(worldId,"timekeeping")){
    if(draft.datingSystemId||draft.calendarDate||draft.calendarBindings?.length||draft.cycle?.anchorCalendar)throw new WorldError("Changing calendar references requires Calendars and Chronology access.",403);
    draft.datingSystemId=retained?.datingSystemId;draft.datingSystemRevision=retained?.datingSystemRevision;draft.calendarDate=retained?.calendarDate;
    draft.calendarBindings=retained?.calendarBindings;
  }
}
export async function changePeople(userId:string,worldId:string,input:unknown) {
  return worldWriteTransaction(userId,worldId,async tx=>{
    const command=loreCommandSchema.parse(input),timeline=await selectedTimeline(tx,worldId,command.timelineId);if(timeline.archivedAt)throw new WorldError("Restore this timeline before editing.",400);
    const [retainedIdentity]=command.action==="create"?[]:await tx.select().from(identity).where(and(eq(identity.worldId,worldId),eq(identity.id,command.id)));
    const family=command.action==="create"?command.draft.family:retainedIdentity?.family;
    if(!family)throw unavailable();
    await lockWorldForWrite(tx,userId,worldId,loreWorldScope(family));
    const count=(await tx.select({n:sql<number>`count(*)::integer`}).from(identity).where(eq(identity.worldId,worldId)))[0].n;
    let entityId:string,previous:LoreRecord|undefined,current:typeof head.$inferSelect|undefined;
    if(command.action==="create"){
      const {geographies:creationGeographies,protectedFields:creationProtection,nameAccounts:creationNames,relationshipPeriods:creationPeriods,periods:creationCivicPeriods,...legacyDraft}=command.draft;const hashDraft={...legacyDraft,...creationGeographies.length?{geographies:creationGeographies}:{},...creationProtection?.length?{protectedFields:creationProtection}:{},...creationNames?.length?{nameAccounts:creationNames}:{},...creationPeriods?.length?{relationshipPeriods:creationPeriods}:{},...creationCivicPeriods?.length?{periods:creationCivicPeriods}:{}};const requestHash=createHash("sha256").update(JSON.stringify({timelineId:timeline.id,draft:hashDraft})).digest("hex");const [retry]=await tx.select().from(identity).where(and(eq(identity.worldId,worldId),eq(identity.creatorId,userId),eq(identity.requestId,command.requestId)));if(retry){if(retry.requestHash!==requestHash)throw conflict();return retry.id;}
      if(count>=LORE_LIMIT)throw new WorldError(`A World supports ${LORE_LIMIT} retained entity identities in this checkpoint.`,400);entityId=randomUUID();await tx.insert(identity).values({id:entityId,worldId,family:command.draft.family,originTimelineId:timeline.id,creatorId:userId,requestId:command.requestId,requestHash});
    }else{entityId=command.id;[current]=await tx.select().from(head).where(and(eq(head.worldId,worldId),eq(head.timelineId,timeline.id),eq(head.entityId,entityId)));if(command.action!=="adopt-source"&&!current)throw unavailable();if((current?.revision??0)!==command.revision)throw conflict();if(current)previous=await detail(tx,worldId,timeline.id,entityId);}
    let next:typeof head.$inferInsert;
    if(command.action==="resolve"||command.action==="accept-parent"||command.action==="adopt-source"){
      if(timeline.primary)throw new WorldError("Choose an alternate timeline to manage sources.",400);
      if(command.action==="resolve"){if(!current?.sourceTimelineId)throw unavailable();next={...current,mode:command.decision==="exclude"?"excluded":(await tx.select().from(version).where(eq(version.id,current.versionId)))[0].timelineId===timeline.id?"interpretation":"inherited",revision:current.revision+1};}
      else {if(!timeline.parentId||(command.action==="adopt-source"&&current)||(command.action==="accept-parent"&&!current?.sourceTimelineId))throw unavailable();const [parent]=await tx.select({h:head,v:version}).from(head).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(head.timelineId,timeline.parentId),eq(head.worldId,worldId),eq(head.entityId,entityId)));if(!parent||parent.h.revision!==command.parentRevision||parent.v.id!==command.parentVersionId)throw conflict();next={worldId,timelineId:timeline.id,entityId,versionId:parent.v.id,revision:(current?.revision??0)+1,sourceTimelineId:timeline.parentId,sourceVersionId:parent.v.id,sourceRevision:parent.h.revision,mode:parent.h.mode==="pending"||parent.h.mode==="excluded"?parent.h.mode:(loreInheritance(parent.v.time,parent.v.archived,parent.v.narrative,timeline.divergenceYear!)==="inherited"&&(await personalAndGeographicReview(tx,[parent.v.id],timeline.divergenceYear!)).has(parent.v.id)?"pending":loreInheritance(parent.v.time,parent.v.archived,parent.v.narrative,timeline.divergenceYear!))};}
    }else{
      if(current&&["pending","excluded"].includes(current.mode))throw new WorldError("Explicitly include this source before editing its interpretation.",400);
      const draft=command.action==="create"||command.action==="save"?{...command.draft}:previous!.draft;
      await validateCollaboratorLoreDraft(tx,userId,worldId,timeline.id,draft,previous);
      if(previous&&draft.family!==previous.family)throw new WorldError("Keep this entity's family; create a different identity deliberately.",400);
      if(command.action==="save"&&previous?.archived)throw new WorldError("Restore this record before editing.",400);
      if(command.action==="create"||command.action==="save"){const existing=new Set(previous?.milestoneRecords.map(m=>m.id)??[]);let added=0;for(const m of draft.milestones){if(m.entryId)existing.add(m.entryId);else added++;}if(existing.size+added>40)throw new WorldError("This entity supports 40 retained milestones, including archived accounts.",400);}
      const versionId=await appendVersion(tx,userId,worldId,timeline.id,entityId,draft,previous,command.action==="archive");
      next={worldId,timelineId:timeline.id,entityId,versionId,revision:(current?.revision??0)+1,mode:current?.sourceTimelineId?"interpretation":"authored",sourceTimelineId:current?.sourceTimelineId??null,sourceVersionId:current?.sourceVersionId??null,sourceRevision:current?.sourceRevision??null};
      if(command.action==="create"||command.action==="save")for(const milestone of draft.milestones){
        let old:EntryRecord|undefined;
        if(milestone.entryId){const [h]=await tx.select({v:worldHistoryVersion,h:worldHistoryHead}).from(worldHistoryHead).innerJoin(worldHistoryVersion,eq(worldHistoryVersion.id,worldHistoryHead.versionId)).where(and(eq(worldHistoryHead.worldId,worldId),eq(worldHistoryHead.timelineId,timeline.id),eq(worldHistoryHead.entityId,milestone.entryId),inArray(worldHistoryHead.mode,["authored","inherited","interpretation"])));if(!h||!h.v.entryId)throw unavailable();if(h.h.revision!==milestone.revision)throw conflict();old={...h.v.payload as EntryRecord,revision:h.h.revision};}
        const eventDraft={...milestone.draft,visibility:draft.visibility==="protected"||((draft.family==="relationship"||(politicalRelationshipFamilies.some(f=>f===draft.family)||["membership","assignment","network","cosmicPrinciple","cosmicConnection"].includes(draft.family)))&&(draft.participants.some(p=>p.protected)||draft.relationshipPeriods?.some(p=>p.protected)||draft.periods?.some(p=>p.protected)||draft.geographies.some(g=>g.protected)))?"protected":milestone.draft.visibility??draft.visibility};
        // An unchanged linked fact does not create a new fictional event or historical revision.
        const [existingLink]=old?await tx.select().from(eventLink).where(and(eq(eventLink.targetId,entityId),eq(eventLink.entryId,old.id),eq(eventLink.versionId,(await tx.select().from(worldHistoryHead).where(and(eq(worldHistoryHead.timelineId,timeline.id),eq(worldHistoryHead.entityId,old.id))))[0].versionId))):[];
        const retainedTargets=old?await tx.select({id:eventLink.targetId}).from(eventLink).where(eq(eventLink.versionId,(await tx.select().from(worldHistoryHead).where(and(eq(worldHistoryHead.timelineId,timeline.id),eq(worldHistoryHead.entityId,old.id))))[0].versionId)):[];
        const unchanged=old&&existingLink&&!(milestone.targets??[]).some(t=>t.id!==entityId&&!retainedTargets.some(r=>r.id===t.id))&&existingLink.eventType===milestone.eventType&&JSON.stringify(milestoneDraft(old))===JSON.stringify(entryDraftSchema.parse(eventDraft));
        const entryId=unchanged?old!.id:await changeHistoryInTransaction(tx,userId,worldId,{entity:"entry",timelineId:timeline.id,action:"save",id:milestone.entryId,revision:milestone.revision,draft:eventDraft});
        const [eventHead]=await tx.select().from(worldHistoryHead).where(and(eq(worldHistoryHead.timelineId,timeline.id),eq(worldHistoryHead.entityId,entryId)));
        if(milestone.targets?.length){
          const targets=milestone.targets.filter(t=>t.id!==entityId),loreIds=targets.filter(t=>t.kind==="lore").map(t=>t.id),placeIds=targets.filter(t=>t.kind==="geography").map(t=>t.id);
          const available=loreIds.length?await tx.select({id:head.entityId,family:version.family,archived:version.archived,mode:head.mode}).from(head).innerJoin(version,eq(version.id,head.versionId)).where(and(eq(head.worldId,worldId),eq(head.timelineId,timeline.id),inArray(head.entityId,loreIds))):[];
          const places=placeIds.length?await tx.select({id:worldGeography.id,archived:sql<boolean>`${worldGeography.archivedAt} is not null`,category:sql<string>`case when ${worldGeography.context}='place' then ${worldGeography.kind} else ${worldGeography.context} end`}).from(worldGeography).where(and(eq(worldGeography.worldId,worldId),inArray(worldGeography.id,placeIds))):[];
          const retainedLinks=await tx.select().from(eventLink).where(eq(eventLink.versionId,eventHead.versionId));
          for(const target of targets){
            const retained=retainedLinks.some(l=>l.targetId===target.id),lore=available.find(r=>r.id===target.id),place=places.find(r=>r.id===target.id);
            if(target.kind==="lore"?(!lore||(!retained&&(lore.archived||["pending","excluded"].includes(lore.mode)))):(!place||(!retained&&place.archived)))throw new WorldError("Choose available milestone identities and places in this World and timeline.",400);
            if(target.kind==="lore"&&!retained){const events=await entityMilestones(tx,worldId,timeline.id,target.id);if(events.length>=40)throw new WorldError("A participating identity supports 40 retained milestones.",400);}
          }
          if(new Set([...retainedLinks.map(l=>l.targetId),entityId,...targets.map(t=>t.id)]).size>100)throw new WorldError("An event supports 100 participating identities and places.",400);
          const newTargets=targets.filter(t=>!retainedLinks.some(l=>l.targetId===t.id));
          if(newTargets.length)await tx.insert(eventLink).values(newTargets.map(t=>({versionId:eventHead.versionId,worldId,entryId,targetId:t.id,loreId:t.kind==="lore"?t.id:null,geographyId:t.kind==="geography"?t.id:null,entityCategory:t.kind==="lore"?available.find(r=>r.id===t.id)!.family:places.find(r=>r.id===t.id)!.category,eventType:milestone.eventType}))).onConflictDoNothing();
        }
        const [link]=await tx.select().from(eventLink).where(and(eq(eventLink.versionId,eventHead.versionId),eq(eventLink.targetId,entityId)));
        if(!link||link.eventType!==milestone.eventType)await tx.insert(eventLink).values({versionId:eventHead.versionId,worldId,entryId,targetId:entityId,loreId:entityId,entityCategory:draft.family,eventType:milestone.eventType}).onConflictDoUpdate({target:[eventLink.versionId,eventLink.targetId],set:{eventType:milestone.eventType}});
      }
    }
    if(!worldProtectedContent(worldId)&&["resolve","accept-parent","adopt-source"].includes(command.action)){const [visible]=await tx.select({id:version.id}).from(version).where(and(eq(version.id,next.versionId),ordinaryLorePinnedSource(worldId,timeline.id,sql`${version.id}`)));if(!visible)throw unavailable();}
    if(current)await tx.update(head).set(next).where(and(eq(head.timelineId,timeline.id),eq(head.entityId,entityId)));else await tx.insert(head).values(next);
    await audit(tx,userId,command.action,next);await tx.update(world).set({updatedAt:new Date()}).where(eq(world.id,worldId));return entityId;
  },"shell");
}

export async function pinnedHistoricalSource(userId:string,worldId:string,timelineId:string,entityId:string,versionId:string,review=false,ordinary=false):Promise<HistoricalSnapshot>{
  await worldReadAccess(userId,worldId,review,"history");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(async tx=>{
    await selectedTimeline(tx,worldId,timelineId);
    const [source]=await tx.select({payload:worldHistoryVersion.payload}).from(head).innerJoin(version,eq(version.id,head.versionId)).innerJoin(history,eq(history.versionId,head.versionId)).innerJoin(worldHistoryVersion,eq(worldHistoryVersion.id,history.historyVersionId)).where(and(eq(head.worldId,worldId),eq(head.timelineId,timelineId),eq(head.entityId,entityId),worldLoreFamilyWhere(worldId,version.family),eq(history.historyVersionId,versionId),ordinary?ordinaryLoreSource(worldId,timelineId,sql`${version.id}`):undefined,ordinary?ordinaryHistorySource(worldId,timelineId,sql`${worldHistoryVersion.id}`):undefined));
    if(!source)throw unavailable();return ordinary&&"time"in source.payload?{...source.payload,notes:""}:source.payload;
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}

export async function peoplesAtPlace(userId:string,worldId:string,timelineId:string,placeId:string,review=false,ordinary=false,offset=0,query="",family?:LoreFamily,category="",lifecycle="",group=""){
  const owner=await worldReadAccess(userId,worldId,review,"shell");
  ordinary=worldOrdinaryContent(worldId,ordinary);
  return db.transaction(async tx=>{const timeline=await selectedTimeline(tx,worldId,timelineId);if(!(await lorePlaces(tx,worldId,ordinary,[placeId])).length)throw unavailable();const ids=await entitiesAtPlace(tx,worldId,timelineId,placeId,ordinary);const rows=(await summaries(tx,worldId,timelineId,ordinary)).filter(r=>ids.has(r.id)&&(!group||(group==="politics"?isPoliticalFamily(r.family):group==="organizations"?isOrganizationFamily(r.family):group==="cosmology"?(isCosmologyFamily(r.family)||isAstronomyFamily(r.family)):group==="stories"?r.family==="story":true))&&(!family||r.family===family)&&`${r.name} ${r.family} ${r.searchNames??""}`.toLowerCase().includes(query.toLowerCase())&&(!category||(r.classification??"").toLowerCase().includes(category.toLowerCase()))&&(!lifecycle||r.archived===(lifecycle==="archived")));return {canEdit:!review&&worldContentEditor(owner,userId)&&!owner.archivedAt&&!timeline.archivedAt,timelineName:timeline.name,records:rows.slice(offset,offset+100).map(clientSummary),hasMore:rows.length>offset+100};},{isolationLevel:"repeatable read",accessMode:"read only"});
}

// Caller must first resolve this pin from an authorized historical territory source.
export async function territoryPoliticalReading(userId:string,worldId:string,timelineId:string,mapId:string,stateId:string,appearanceVersionId:string,territoryId:string,relationshipId:string,review=false,ordinary=false) {
  const {getMapStates}=await import("./map-state-service");
  const state=await getMapStates(userId,worldId,mapId,timelineId,{stateId,versionId:appearanceVersionId,review,ordinary});
  const relation=state.bundle.maps.find(m=>m.id===mapId)?.territories?.find(t=>t.id===territoryId)?.relationships.find(r=>r.id===relationshipId);
  if(!relation)throw unavailable();
  return db.transaction(tx=>detail(tx,worldId,timelineId,relation.entityId,ordinary,{versionId:relation.versionId,revision:relation.revision}),{isolationLevel:"repeatable read",accessMode:"read only"});
}
