import "server-only";
import {and,eq,sql} from "drizzle-orm";
import {atlasAssetVersion} from "@/db/world-asset-schema";
import {readAssetObject,readBuiltInPixelArtwork} from "@/features/worlds/atlas-asset-storage";
import {mapDocument,type MapDocument,type MapChunk} from "@/features/map-rendering/map-document";
import {matchesBundledArtwork} from "@/features/map-rendering/bundled-artwork";
import {authorizeWorldRead} from "@/features/worlds/world-access-service";
import {continuityAccessState} from "@/features/worlds/world-continuity-state";
import {readBodies} from "@/features/worlds/pixel-map-service";
import {assertSourceUse,assetRightsId,assertWorldSourceUse} from "@/features/worlds/source-rights-store";
import {hiddenMapPlaces} from "@/features/worlds/pixel-map-geography";
import type {AtlasReadModel} from "@/features/worlds/atlas-read-model";
import {ensure,one,rows,type Tx} from "@/features/tabletop-session/authority";
import type {Edge,Settings,Publication} from "./model";
import {ownerOf} from "./records";

export type Source={document:MapDocument;bodies:Record<string,MapChunk>;hidden:Set<string>;model:AtlasReadModel;image?:Buffer};
export async function entrances(tx:Tx,world:string,map:string){
  const list=await rows<Edge>(tx,sql`select id,revision,name as label,
    json_build_object('x',case when source_map_id=${map} then source_x else target_x end,
      'y',case when source_map_id=${map} then source_y else target_y end) as "from",
    json_build_object('x',case when source_map_id=${map} then target_x else source_x end,
      'y',case when source_map_id=${map} then target_y else source_y end) as "to",
    case when source_map_id=${map} then target_map_id else source_map_id end as destination
    from world_pixel_transition where world_id=${world} and archived_at is null and not protected
    and (source_map_id=${map} or (reciprocal and target_map_id=${map})) order by id limit 257`);
  ensure(list.length<=256,"Review the entrance count before publication.");return list;
}

// A Campaign's own World, or an explicit adoption by the common Campaign
// and World owner. A collaborator, canon reader or another Campaign has no
// ability to convey that access. Always check the *current* author and rights.
export async function approvedSource(tx:Tx,campaign:number,pin:Pick<Settings,"world"|"map"|"revision">,expected?:Publication,resource?:string){
  const owner=await ownerOf(tx,campaign);
  if(expected)ensure(expected.active&&expected.approval===owner);
  const {world,map,revision}=pin;
  const access=await authorizeWorldRead(owner,world,false,"atlas",tx,true);
  ensure(access.permission.role==="owner"&&access.permission.canCreateWorld);
  const parent=await continuityAccessState(tx,world,owner);
  if(parent)ensure(parent.campaignId===campaign&&!parent.detached&&!parent.campaignArchived&&parent.actorManagesCampaign);
  const context=parent?.contextId??null;
  if(expected)ensure(context===expected.context);
  const row=await one<{document:unknown;head:number}>(tx,sql`select v.snapshot->'document' as document,m.revision as head
    from world_pixel_map m join world w on m.world_id=w.id join world_pixel_map_version v on m.id=v.map_id
    where w.id=${world} and w.owner_id=${owner} and w.archived_at is null and m.id=${map} and v.revision=${revision}
    and not m.protected and m.archived_at is null and v.snapshot->>'world_id'=w.id
    and (v.snapshot->>'protected')::boolean=false and v.snapshot->>'archived_at' is null
    and not exists (select 1 from world_pixel_appearance a where a.map_id=m.id)`);
  if(!expected)ensure(row.head===revision,"The Atlas revision changed. Review the saved version first.");
  await assertWorldSourceUse(tx,world,["display","customer-access"],true);
  const document=mapDocument.parse(row.document);
  // Verify the pinned objects, not a mutable library head. A missing image
  // must stop movement as well as a fresh GET. Keep at most one private
  // file beyond this loop, and only for the requested authorized projection.
  const requested=document.images?.find(i=>i.id===resource)?.artwork??resource;
  let image:Buffer|undefined;
  for(const art of document.artwork){
    if(art.id==="starter"||matchesBundledArtwork(art)){
      await readBuiltInPixelArtwork(art);continue;
    }
    await assertSourceUse(tx,await assetRightsId(tx,art.id,art.version),["display","customer-access"]);
    const [v]=await tx.select({objects:atlasAssetVersion.objects}).from(atlasAssetVersion)
      .where(and(eq(atlasAssetVersion.assetId,art.id),eq(atlasAssetVersion.version,art.version)));
    const pixel=v?.objects.find(o=>o.type==="pixel");ensure(pixel);
    const bytes=await readAssetObject(pixel);
    if(art.id===requested)image=bytes;
  }
  const bodies=await readBodies(tx,document.chunks);
  const model:AtlasReadModel={format:"serrian-atlas-read",version:1,audience:"referee",worldId:world,mapId:map,revision,document,bodies};
  const hidden=await hiddenMapPlaces(tx,world);
  const source:Source={document,bodies,model,hidden,image};
  return {source,owner,context};
}
export async function readPublished(tx:Tx,campaign:number,pin:Publication,resource?:string){
  return (await approvedSource(tx,campaign,pin,pin,resource)).source;
}
