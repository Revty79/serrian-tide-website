import "server-only";
import {alignScenes,linkedScenes} from "./scene-publication";
import {alignBattlefields,checkBattlefields} from "@/features/tabletop-battle/publication";
import {sql} from "drizzle-orm";
import {db} from "@/db";
import {authorize,ensure,Refusal,notify,rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {sourceReleaseChoices} from "@/features/worlds/world-source-release-service";
import {readAtlasModel} from "@/features/worlds/atlas-read-model";
import {terrain} from "./terrain";
import type {MapOperation,Pin,Publication,Room,Settings} from "./model";
import {approvedSource,entrances,readPublished} from "./source";
import {loadPin,store,mapsReady,mapUpdate} from "./records";

export async function choices(tx:Tx,c:Context){
  const list=await rows<{map:string;world:string;name:string;worldName:string;revision:number;width:number;height:number;
    original:string|null;release:string|null;publishedAt:Date|null;pin:number|null;data:Publication|null}>(tx,sql`
    select m.id map,m.world_id world,m.name,w.name "worldName",m.revision,(m.document->>'width')::int width,
    (m.document->>'height')::int height,r.world_id original,r.id release,r.created_at "publishedAt",b.revision pin,b.details data
    from world_pixel_map m join world w on w.id=m.world_id
    left join world_campaign_continuity x on x.world_id=w.id left join world_campaign_context k on k.id=x.context_id
    left join world_source_release r on r.id=x.release_id
    left join tabletop_map_state b on b.campaign_id=${c.campaign} and b.subject='publication:'||m.id
    where w.owner_id=${c.user} and w.archived_at is null and m.archived_at is null and not m.protected
    and not exists(select 1 from world_pixel_appearance a where a.map_id=m.id)
    and (x.context_id is null or (k.removed_at is null and k.campaign_id=${c.campaign}))
    order by b.id nulls last,w.name,m.name,m.id`);
  const updates=new Set<string>();
  for(const original of new Set(list.map(m=>m.original).filter((v):v is string=>!!v))){
    const choices=await sourceReleaseChoices(c.user,{worldId:original});
    for(const m of list)if(m.original===original&&m.publishedAt&&choices.releases.some(x=>x.id!==m.release&&Date.parse(x.createdAt)>new Date(m.publishedAt!).getTime()))updates.add(m.world);
  }
  return list.map(m=>({...m,newSource:updates.has(m.world)}));
}
export type MapChoice=Awaited<ReturnType<typeof choices>>[number];

async function notifyMaps(tx:Tx,c:Context){
  for(const row of await rows<{id:number}>(tx,sql`select id from campaign_session where campaign_id=${c.campaign} and status='active'`))
    await notify(tx,{campaign:c.campaign,session:row.id});
}

async function inspect(tx:Tx,c:Context,settings:Settings,prior?:Pin){
  const {source,owner,context}=await approvedSource(tx,c.campaign,settings);
  const board=terrain(source,settings);
  ensure(board.cell(settings.entry).clear,"Choose a clear entrance cell and confirm how unmarked ground works.");
  const edges=await entrances(tx,settings.world,settings.map);
  const publication:Publication={...settings,context,edges,approval:owner,active:true};
  if(prior){
    const old={...prior.data,active:true};
    const {document:before}=await readPublished(tx,c.campaign,old);
    const next=source.document;
    const rooms=await rows<{details:Room}>(tx,sql`select m.details from tabletop_map_state m join campaign_session s on s.id=m.session_id
      where m.campaign_id=${c.campaign} and s.status<>'completed' and m.subject ~ '^scene:[0-9]+$'`);
    const active=rooms.filter(r=>r.details.entry===settings.map||Object.values(r.details.locations).some(a=>a.map===settings.map||a.seen[settings.map]));
    if(active.length||(await linkedScenes(tx,c,settings.map)).length){
      const geometry=(d:typeof next)=>JSON.stringify([d.width,d.height,d.wrapEastWest,d.family,d.calibration,d.grid?.shape,d.grid?.spacing,d.grid?.x,d.grid?.y,d.level,d.parent]);
      ensure(geometry(before)===geometry(next),"The map geometry changed. Keep the current version and repair the layout in Atlas, or finish affected Scenes before replacing it.");
      await checkBattlefields(tx,c,source,settings);
      for(const r of active)for(const actor of Object.values(r.details.locations))
        if(actor.map===settings.map)ensure(board.cell(actor).clear,"An occupied cell is no longer safe. Keep the last version and resolve the position in play first.");
      const links=(d:typeof next)=>JSON.stringify(d.objects.filter(o=>o.structure||o.mechanics.door||o.mechanics.connection||o.mechanics.interactive)
        .map(o=>[o.id,o.structure,o.x,o.y,o.width,o.height,o.mechanics]));
      ensure(links(before)===links(next)&&old.edges.every(e=>edges.some(x=>e.id===x.id&&e.revision===x.revision)),"A linked structure, object or entrance changed. Preserve the current version until affected Scenes are resolved.");
    }
  }
  return publication;
}

export async function changePublication(tx:Tx,c:Context,op:Extract<MapOperation,{op:"approve"|"withdraw"}>){
  ensure(!c.player);
  const map=op.op==="approve"?op.settings.map:op.map;
  const old=await loadPin(tx,c.campaign,map);
  if(op.op==="withdraw"){
    ensure(old?.data.active&&old.revision===op.pin);
    await store(tx,c,map,old.revision,{...old.data,active:false});
    await notifyMaps(tx,c);return {message:"Map access withdrawn. Existing positions are preserved."};
  }
  ensure(op.expected===(old?.revision??0));
  const approved=await inspect(tx,c,op.settings,old);
  await store(tx,c,map,op.expected,approved);
  await alignBattlefields(tx,c,map,op.expected+1);
  await alignScenes(tx,c,map,op.expected+1);
  await notifyMaps(tx,c);
  return {message:"Campaign map approved. Its publication and entrance are ready for play."};
}

// Publication is a separate explicit Atlas control. A normal map save can
// advance the editor head without changing an ongoing game.
export async function publishAtlas(user:string,world:string,map:string,revision:number){
  ensure(await mapsReady(db),mapUpdate);
  const candidates=await db.execute<{campaign:number}>(sql`select m.campaign_id as campaign from tabletop_map_state m
    join campaign c on c.id=m.campaign_id where c.created_by_user_id=${user} and c.archived_at is null
    and m.subject=${"publication:"+map} and m.details->>'world'=${world} and m.details->>'active'='true' order by c.id`);
  ensure(candidates.rows.length,"Add this map in Convergence → Prepare → Maps before publishing a change.");
  await readAtlasModel(user,world,map,revision,"referee");
  const results:string[]=[];
  for(const {campaign} of candidates.rows){
    results.push(await db.transaction(async tx=>{
      const c=await authorize(tx,{user,campaign},"owner",true);
      const old=await loadPin(tx,campaign,map);
      ensure(old?.data.active&&old.data.world===world&&old.data.approval===user);
      if(old.data.revision===revision)return "Already current";
      // Independent Campaigns review external updates. Only a local Campaign
      // continuity can auto-follow its own explicitly published revisions.
      if(!old.data.context){await notifyMaps(tx,c);return "Source update available for Campaign review";}
      const {label,camera,sight,entry,floor}=old.data;
      const candidate={world,map,revision,label,camera,sight,entry,floor};
      try{
        const updated=await inspect(tx,c,candidate,old);
        await store(tx,c,map,old.revision,updated);
      }catch(error){
        if(!(error instanceof Refusal))throw error;
        await store(tx,c,map,old.revision,{...old.data,blocked:revision});
        await alignBattlefields(tx,c,map,old.revision+1);
        await alignScenes(tx,c,map,old.revision+1);
        await notifyMaps(tx,c);
        return "Kept the last safe version. Review the entrance, layout and occupied locations in Convergence";
      }
      await alignBattlefields(tx,c,map,old.revision+1);
      await alignScenes(tx,c,map,old.revision+1);
      await notifyMaps(tx,c);
      return "Campaign updated";
    }));
  }
  return results.join(". ")+".";
}
