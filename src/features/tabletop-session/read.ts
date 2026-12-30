import "server-only";
import {interactions} from "@/features/tabletop-interaction/records";
import {mapsReady} from "@/features/tabletop-map/records";
import {choices as mapChoices} from "@/features/tabletop-map/publication";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaignInventoryItem } from "@/db/realm-schema";
import { item } from "@/db/item-schema";
import { catalogVisibilityPredicate } from "@/features/catalog-visibility/catalog-query";
import { listCreatureCatalogInTransaction } from "@/features/tabletop-operations/creature-spawn-service";
import { authorize, launchVersion, members, rows, roster, type Member, type Principal } from "./authority";
import { invitations } from "./membership";
import { readLive } from "@/features/tabletop-multiplayer/read";
import { library, shared } from "./materials";
import { lines } from "./conversation";
import { chronicle } from "./chronicle";

export function director(c:Principal) {
  return db.transaction(async tx=>{
    const ctx=await authorize(tx,c,"owner");
    const [opening]=c.session?await rows<{id:number;title:string;description:string;location:string;revision:number}>(tx,sql`select s.id,s.title,s.description,s.location_label as location,p.revision from tabletop_preparation p
      join campaign_session_scene s on s.id=p.scene_id where p.session_id=${c.session} and p.kind='opening'`):[];
    const people=await rows<{id:string;name:string}>(tx,sql`select u.id,coalesce(u.username,u.name) as name from campaign_player p
      join "user" u on u.id=p.user_id join user_role r on r.user_id=u.id and r.role='player'
      where p.campaign_id=${c.campaign} and not p.is_npc_controller order by name,u.id`);
    const available=await rows<Member>(tx,sql`${members(c.campaign)} order by c.name,c.id`);
    const packs=await library(tx,ctx);
    const participants=c.session?await roster(tx,c):[];
    const present=c.session && c.scene?await roster(tx,c,c.scene):[];
    const encounters=c.session?await rows<{id:number;title:string;scene:number;status:string;notes:string}>(tx,sql`select id,title,scene_id as scene,status,god_notes as notes
      from campaign_session_encounter where session_id=${c.session} order by scene_id,sequence_number`):[];
    const sceneNotes=c.session?await rows<{id:number;title:string;notes:string}>(tx,sql`select id,title,god_notes as notes
      from campaign_session_scene where session_id=${c.session} order by sequence_number`):[];
    const items=await tx.select({id:item.id,name:item.name}).from(item).innerJoin(campaignInventoryItem,eq(campaignInventoryItem.itemId,item.id))
      .where(and(eq(campaignInventoryItem.campaignId,c.campaign),isNull(item.archivedAt),catalogVisibilityPredicate(item,c.user,"canon-and-mine"))).orderBy(asc(item.name));
    const creatures=c.session?(await listCreatureCatalogInTransaction(tx,c.user,c.campaign)).map(({id,name,family,size})=>({id,name,family,size})):[];
    const mapAccess=await mapsReady(tx);
    const hazards=mapAccess&&ctx.session&&ctx.scene?(await interactions(tx,ctx)).data.hazards??[]:[];
    return {mapAccess,hazards,maps:mapAccess?await mapChoices(tx,ctx):[],live:await readLive(tx,ctx),opening,sessionTitle:ctx.sessionTitle,version:await launchVersion(tx,ctx),status:ctx.status,sceneStatus:ctx.sceneStatus,people,available,participants,present,packs,
      encounters,sceneNotes,items,creatures,invites:await invitations(tx,c.user,c.campaign),
      lines:await lines(tx,ctx),events:await chronicle(tx,ctx)};
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}
export type Director=Awaited<ReturnType<typeof director>>;

export function playerMaterials(c:Principal) {
  return db.transaction(async tx=>{
    const ctx=await authorize(tx,c,"player");
    const past=await rows<{id:number;title:string}>(tx,sql`select s.id,s.title from campaign_session s join campaign_session_roster r on s.id=r.session_id
      where s.status='completed' and s.campaign_id=${c.campaign} and r.character_id=${c.player} order by s.sequence_number desc`);
    const archive=await rows<{id:number;session:number;author:string;speaker:string;content:string;at:string;kind:string;scene:number}>(tx,sql`
      select m.id,m.session_id as session,m.author_name as author,m.speaker,m.content,m.created_at::text as at,m.kind,m.scene_id as scene
      from session_chat_message m join campaign_session s on s.id=m.session_id join campaign_session_roster r on r.session_id=m.session_id
      where s.campaign_id=${c.campaign} and s.status='completed' and r.character_id=${c.player}
      and m.audience @> ${JSON.stringify([{owner:c.user,id:c.player}])}::jsonb order by m.id desc`);
    const adjustments=await rows<{id:number;title:string;experience:number;fame:number;quintessence:number;at:string}>(tx,sql`select a.id,s.title,
      a.experience,a.fame,a.quintessence,a.created_at::text as at from tabletop_award_supplement a join campaign_session s on s.id=a.session_id
      where a.campaign_id=${c.campaign} and a.character_id=${c.player} order by a.id desc`);
    return {live:await readLive(tx,ctx),lines:await lines(tx,ctx),hands:await shared(tx,ctx),past,archive,adjustments};
  },{isolationLevel:"repeatable read",accessMode:"read only"});
}
export type Reader=Awaited<ReturnType<typeof playerMaterials>>;
