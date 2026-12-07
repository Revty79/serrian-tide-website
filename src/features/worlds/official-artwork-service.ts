import "server-only";

import {sql} from "drizzle-orm";
import {db} from "@/db";
import {bundledSpriteCollection, bundledSpriteImage, bundledSpriteReference, installedBundledSprites} from "@/features/appearances/bundled-sprite-artwork";
import {spriteRegistration} from "@/features/appearances/sprite-artwork";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";
import {bundledArtwork, bundledArtworkImage} from "@/features/map-rendering/bundled-artwork";
import {artworkLibraryAvailable, collectionAccess} from "./artwork-library-service";
import {artworkGalleryPageSize, artworkItemKey, artworkPreviewUrl, officialArtworkFilters, type ArtworkGalleryRow, type ArtworkIdentity, type ArtworkInspector, type ArtworkUsage} from "./official-artwork-model";
import type {WorldConnection} from "./world-access-service";
import {WorldError} from "./world-errors";
import {currentWorldUsageActor} from "./world-usage-service";

type GalleryData = ArtworkGalleryRow & {asset:PackageAsset|null};
export async function requireOfficialArtworkAdmin(tx:WorldConnection,userId:string,write=false) {
  if (!(await currentWorldUsageActor(tx,userId,write)).admin) throw new WorldError("The official artwork library requires administrator access.",403);
  if (!await artworkLibraryAvailable(tx) || !(await tx.execute<{ready:boolean}>(sql`
    select to_regclass('public.sprite_appearance_pin') is not null
      and to_regclass('public.world_pixel_construction_use') is not null
      and to_regclass('public.atlas_pixel_bundled_artwork') is not null ready`)).rows[0]?.ready) {
    throw new WorldError("This library needs the previously reviewed Atlas and sprite database updates. Saved artwork remains available through its existing records.",409);
  }
}

export function artworkImage(collectionId:string,collectionVersion:number,assetId:string,assetVersion:number) {
  const query = new URLSearchParams({collection:collectionId, collectionVersion:String(collectionVersion), asset:assetId, version:String(assetVersion)});
  return "/api/artwork/image?"+query;
}

async function builtInArtwork(tx:WorldConnection) {
  const sprites = await installedBundledSprites(tx);
  const maps = (await tx.execute<{id:string;version:number}>(sql
    `select asset_id id,version from atlas_pixel_bundled_artwork`)).rows;
  return [
    ...sprites.map(asset=>{
      const ref=bundledSpriteReference(asset);
      const collection=bundledSpriteCollection(asset);
      return {collection_id:ref.collectionId,collection_version:ref.collectionVersion,collection:collection.name,
        description:collection.description,entry:asset,image:bundledSpriteImage(asset)};
    }),
    ...bundledArtwork.filter(pack=>maps.some(row=>row.id===pack.asset.id&&row.version===pack.asset.version)).map(pack=>({
      collection_id:pack.id,collection_version:pack.version,collection:pack.name,description:pack.description,
      entry:pack.asset,image:bundledArtworkImage(pack,pack.asset.slicing.framePixels),
    })),
  ];
}

type Filters = ReturnType<typeof officialArtworkFilters.parse>;

async function gallery(tx:WorldConnection,filters:Filters,identity?:ArtworkIdentity,builtin=true,bodyFor?:PackageAsset) {
  const bundled = builtin ? await builtInArtwork(tx) : [];
  const sort = filters.sort==="added" ? sql`added desc nulls last` : filters.sort==="modified" ? sql`modified desc nulls last` : sql`lower(name)`;
  const data = await tx.execute<GalleryData>(sql`
    with entries as (
      select c.id collection_id, c.head_version collection_version, head.manifest->'collection'->>'name' collection,
        head.manifest->'collection'->>'description' description, c.archived collection_archived, p.manifest published,
        x.entry, x.kind, x.ordinality, a.archived asset_archived,
        coalesce(a.created_at,first_edition.added,c.created_at) added,
        greatest(coalesce(av.created_at,head.created_at),coalesce(first_edition.modified,head.created_at)) modified,
        coalesce(head.manifest->'retiredSpriteIds' ? (x.entry->>'id'), false) sprite_archived, null::text image
      from artwork_collection c
      join artwork_collection_version head on head.collection_id=c.id and head.version=c.head_version
      left join artwork_collection_version p on p.collection_id=c.id and p.version=c.published_version
      cross join lateral (
        select entry,'asset' kind,ordinality from jsonb_array_elements(head.manifest->'assets') with ordinality as e(entry,ordinality)
        union all
        select entry,'kit',ordinality from jsonb_array_elements(coalesce(head.manifest->'constructions','[]')) with ordinality as e(entry,ordinality)
      ) x
      left join atlas_asset a on x.kind='asset' and a.id=x.entry->>'id'
      left join atlas_asset_version av on av.asset_id=a.id and av.version=(x.entry->>'version')::int
      left join lateral (
        select min(v.created_at) added,max(v.created_at) filter(where v.version=c.head_version) modified
        from artwork_collection_version v
        where v.collection_id=c.id and x.kind='kit'
          and v.manifest->'constructions' @> jsonb_build_array(jsonb_build_object('id',x.entry->>'id'))
      ) first_edition on x.kind='kit'
      where c.official and (${identity?.collectionId ?? filters.collection}='' or c.id=${identity?.collectionId ?? filters.collection})
      union all
      select b.collection_id,b.collection_version,b.collection,b.description,false,null,b.entry,'asset',0,
        false,null,null,false,b.image
      from jsonb_to_recordset(${JSON.stringify(bundled)}::jsonb) b(collection_id text,collection_version int,collection text,description text,entry jsonb,image text)
      where (${identity?.collectionId ?? filters.collection}='' or b.collection_id=${identity?.collectionId ?? filters.collection})
    ), classified as (
      select entries.*, entry->>'id' id, (entry->>'version')::int version, entry->>'name' name,
        case when image is not null then 'built-in' when collection_archived or asset_archived or sprite_archived then 'archived'
        when coalesce(published->(case kind when 'kit' then 'constructions' else 'assets' end) @> jsonb_build_array(jsonb_build_object('id',entry->>'id','version',(entry->>'version')::int)),false) then 'published'
        else 'draft' end status,
        array_remove(array[
          case when kind='kit' or not (entry ? 'sprite' or entry ? 'illustration') then 'atlas'
               when entry ? 'illustration' and entry->>'illustration'='item' or entry->'sprite' ? 'equipment' then 'items'
               when entry ? 'illustration' or entry->'sprite'->>'kind'='complete' then 'figures' else 'character' end,
          case entry->>'illustration' when 'item' then 'inventory' when 'character' then 'portrait' when 'race' then 'illustration' when 'creature' then 'illustration' end,
          case when entry->'sprite' ? 'equipment' then 'equipment'
               when entry->'sprite'->>'kind'='body' then 'body'
               when entry->'sprite'->>'component' in ('coloration','hair','facial-hair','clothing','armor','accessory') then entry->'sprite'->>'component'
               when entry->'sprite'->>'kind'='layer' then 'anatomy'
               when entry->'sprite'->>'kind'='complete' and (entry->'tags' ? 'preset' or lower(entry->>'name') like '%npc%') then 'npc'
               when entry->'sprite'->>'kind'='complete' and (entry->'tags' ? 'form' or lower(entry->>'name') like '%form%') then 'form'
               when entry->'sprite'->>'kind'='complete' then 'creature' end,
          case when (entry->>'illustration'='item' or entry->'sprite' ? 'equipment') and
            lower(concat_ws(' ',entry->>'name',entry->>'tags')) ~ '(^|[^a-z])(weapon|sword|axe|dagger|spear|bow|mace)s?([^a-z]|$)' then 'weapon' end,
          case when (entry->>'illustration'='item' or entry->'sprite' ? 'equipment') and
            lower(concat_ws(' ',entry->>'name',entry->>'tags')) ~ '(^|[^a-z])(shield|buckler)s?([^a-z]|$)' then 'shield' end,
          case when entry->'sprite'->'equipment'->>'state'='worn' then 'worn'
            when entry->'sprite'->'equipment'->>'slot' in ('main-hand','off-hand') then 'carried' end,
          case when kind='kit' then 'kits' when not (entry ? 'sprite' or entry ? 'illustration') and entry->>'kind'='tile-sheet' then 'tiles' when not (entry ? 'sprite' or entry ? 'illustration') then 'objects' end,
          case when entry->'autotiles' is not null and jsonb_array_length(entry->'autotiles')>0 then 'connecting' end,
          case when f.categories ~ '(terrain|ground|sand|snow)' then 'terrain' end,
          case when f.categories ~ '(mountain|relief|hill)' then 'relief' end,
          case when f.categories ~ '(vegetation|forest|plant|tree)' then 'vegetation' end,
          case when f.categories ~ '(water|river|ocean)' then 'water' end,
          case when f.categories ~ '(path|street|road|rail)' then 'paths' end,
          case when f.categories ~ '(wall|floor|interior)' then 'interiors' end,
          case when f.categories ~ '(building|structur|architecture)' then 'buildings' end,
          case when f.categories ~ 'furniture' then 'furniture' end,
          case when f.categories ~ '(vehicle|rail car|ship|spacecraft)' then 'vehicles' end
        ],null) labels,
        array_remove(array[entry->'sprite'->>'bodyFamily', entry->'sprite'->'equipment'->>'slot', entry->'document'->>'family'],null)
          || array(select jsonb_array_elements_text(coalesce(entry->'families','[]'))) compatibility,
        coalesce(jsonb_array_length(entry->'animations')>0,false) or exists(select 1 from jsonb_array_elements(coalesce(entry->'sprite'->'clips','[]')) clip where jsonb_array_length(clip->'frames')>1) animated,
        kind='asset' and image is null and exists(
          select 1 from atlas_source_rights s
          cross join lateral (select review from atlas_source_review r where r.source_id=s.id order by revision desc limit 1) latest
          where s.subject_kind='asset' and s.subject_id=entry->>'id' and s.subject_version=entry->>'version'
            and latest.review->>'decision' in ('hold','rejected')
        ) "rightsNeedReview"
      from entries
      left join lateral (
        select lower(string_agg(concat_ws(' ',frame->>'category',frame->>'subcategory',frame->>'name'),' ')) categories
        from jsonb_array_elements(coalesce(entry->'frames','[]')) frame
        where not (entry ? 'sprite' or entry ? 'illustration')
      ) f on true
    )
    select collection_id "collectionId",collection_version "collectionVersion",id,kind,name,collection,description,version,status,collection_archived "collectionArchived",labels,
      compatibility,image,animated,"rightsNeedReview",added::text,modified::text, ${identity||bodyFor ? sql`case when kind='asset' then entry else null end` : sql`null::jsonb`} asset
    from classified
    where (${filters.search}='' or strpos(lower(concat_ws(' ',name,collection,entry->>'tags')),lower(${filters.search}))>0)
      and (${filters.category}='' or ${filters.category}=any(labels))
      and (${filters.compatibility}='' or exists(select 1 from unnest(compatibility) k
        where strpos(lower(replace(k,'-',' ')),lower(replace(${filters.compatibility},'-',' ')))>0))
      and (${filters.status}='all' and (${!!identity} or not ${builtin} or status<>'archived') or status=${filters.status} or ${filters.status}='review' and (status='draft' or "rightsNeedReview")
        or ${filters.status}='unassigned' and image is null
          and (kind='kit' and not exists(select 1 from world_pixel_construction_use u where u.collection_id=classified.collection_id and u.definition_id=id)
            or kind='asset'
              and not exists(select 1 from sprite_appearance_pin u where u.asset_id=id)
              and not exists(select 1 from world_pixel_asset_use u where u.asset_id=id)
              and not exists(select 1 from atlas_asset_usage u where u.asset_id=id)
              and not exists(select 1 from atlas_source_rights s join atlas_source_use u on u.source_id=s.id where s.subject_kind='asset' and s.subject_id=classified.id)
              and not exists(select 1 from artwork_collection_version v where v.collection_id=classified.collection_id and v.manifest->'constructions' @> jsonb_build_array(jsonb_build_object('document',jsonb_build_object('artwork',jsonb_build_array(jsonb_build_object('id',classified.id))))))))
      ${identity ? sql`and id=${identity.id} and kind=${identity.kind}` : sql``}
      ${bodyFor?.sprite?sql`and entry->'sprite' @> ${JSON.stringify({kind:"body",bodyFamily:bodyFor.sprite.bodyFamily,alignment:bodyFor.sprite.alignment,clips:bodyFor.sprite.clips})}::jsonb
        and entry->'slicing' @> ${JSON.stringify({columns:bodyFor.slicing.columns,rows:bodyFor.slicing.rows,framePixels:bodyFor.slicing.framePixels})}::jsonb` : sql``}
    order by ${sort},collection_id,kind,id limit ${artworkGalleryPageSize+1} offset ${filters.page*artworkGalleryPageSize}`);
  return data.rows.map(row=>({...row,image:row.image??(row.kind==="asset" ? artworkImage(row.collectionId,row.collectionVersion,row.id,row.version) : null)}));
}

export async function listOfficialArtwork(userId:string,filters:Filters) {
  await requireOfficialArtworkAdmin(db,userId);
  const rows=await gallery(db,filters);
  await requireOfficialArtworkAdmin(db,userId);
  return {items:rows.slice(0,artworkGalleryPageSize),hasMore:rows.length>artworkGalleryPageSize};
}

export async function officialArtworkCollections(userId:string,{search,collection}:Pick<Filters,"search"|"collection">) {
  await requireOfficialArtworkAdmin(db,userId);
  const pageSize=120;
  const rows=(await db.execute<{id:string;name:string;description:string;tags:string[];revision:number;archived:boolean}>(sql`
    select c.id,v.manifest->'collection'->>'name' name,v.manifest->'collection'->>'description' description,
      v.manifest->'collection'->'tags' tags,c.revision,c.archived
    from artwork_collection c join artwork_collection_version v on v.collection_id=c.id and v.version=c.head_version
    where c.official and (c.id=${collection} or ${search}='' or strpos(lower(v.manifest->'collection'->>'name'),lower(${search}))>0)
    order by (c.id=${collection}) desc,lower(v.manifest->'collection'->>'name'),c.id limit ${pageSize+1}`)).rows;
  await requireOfficialArtworkAdmin(db,userId);
  return {items:rows.slice(0,pageSize),hasMore:rows.length>pageSize};
}

export async function officialArtworkRow(tx:WorldConnection,item:ArtworkIdentity,builtin=true) {
  const [row]=await gallery(tx,officialArtworkFilters.parse({}),item,builtin);
  if (!row) throw new WorldError("This official artwork is unavailable. Refresh the gallery.",404);
  return row;
}

export async function officialArtworkUsage(tx:WorldConnection,item:ArtworkIdentity):Promise<{usage:ArtworkUsage[];pinWitness:string}> {
  const rows=await tx.execute<{label:string;active:number;historical:number;protected:number;witness:string}>(sql`
    with pins as (
      select case when v.document->'illustration' @> jsonb_build_object('assetId',p.asset_id)
                    then case when t.item_id is not null then 'Inventory images' else 'Portraits and illustrations' end
                  when t.race_id is not null and v.document->'defaultBody' @> jsonb_build_object('assetId',p.asset_id) then 'Race body foundations'
                  when t.race_id is not null and v.document->'defaultComponents' @> jsonb_build_array(jsonb_build_object('assetId',p.asset_id)) then 'Race default appearance parts'
                  when t.race_id is not null and v.document->'library' @> jsonb_build_array(jsonb_build_object('assetId',p.asset_id)) then 'Race customization choices'
                  when t.race_id is not null then 'Race alternate forms'
                  when t.item_id is not null then 'Equipment appearances'
                  when t.creature_id is not null then 'Creature defaults and alternate forms'
                  when c.is_npc then 'NPCs' else 'Player Characters' end label,
        (p.revision=t.revision) active, t.character_id is not null private,
        concat_ws(':',p.target_id,p.revision,p.collection_version,p.asset_version) key
      from sprite_appearance_pin p join sprite_appearance_target t on t.id=p.target_id
      join sprite_appearance_version v on v.target_id=p.target_id and v.revision=p.revision
      left join campaign_character c on c.id=t.character_id
      where ${item.kind==="asset"} and p.asset_id=${item.id}
      union all
      select case when exists(select 1 from world_campaign_continuity c where c.world_id=m.world_id) then 'Campaign World maps'
                  when m.protected then 'Protected Atlas maps'
                  when a.map_id is not null then 'Historical and alternate map appearances' else 'Atlas maps' end,
        m.revision=p.revision and m.archived_at is null,m.protected,concat_ws(':',p.map_id,p.revision,p.asset_version)
      from world_pixel_asset_use p join world_pixel_map m on m.id=p.map_id
      left join world_pixel_appearance a on a.map_id=m.id where ${item.kind==="asset"} and p.asset_id=${item.id}
      union all
      select 'Placed construction kits and templates', m.revision=k.revision and m.archived_at is null,m.protected,
        concat_ws(':',k.map_id,k.revision,k.instance_id,k.definition_version)
      from world_pixel_construction_use k join world_pixel_map m on m.id=k.map_id
      where ${item.kind==="kit"} and k.collection_id=${item.collectionId} and k.definition_id=${item.id}
      union all
      select 'Saved Atlas compositions',coalesce(h.revision=p.revision,false),true,
        concat_ws(':',p.world_id,p.kind,p.map_id,p.revision,p.asset_version)
      from atlas_asset_usage p left join atlas_composition h on h.world_id=p.world_id and h.kind=p.kind and h.map_id=p.map_id
      where ${item.kind==="asset"} and p.asset_id=${item.id}
      union all
      select 'Construction definitions', c.head_version=v.version, true,
        concat_ws(':',v.collection_id,v.version,k->>'id',k->>'version')
      from artwork_collection_version v join artwork_collection c on c.id=v.collection_id and c.official
      cross join lateral jsonb_array_elements(coalesce(v.manifest->'constructions','[]')) k
      where ${item.kind==="asset"} and k->'document'->'artwork' @> jsonb_build_array(jsonb_build_object('id',${item.id}::text))
      union all
      select 'Retained World rights references',false,true,concat_ws(':',r.world_id,r.source_id,r.kind,r.target_id,r.version)
      from atlas_source_rights s join atlas_source_use r on r.source_id=s.id
      where ${item.kind==="asset"} and s.subject_kind='asset' and s.subject_id=${item.id}
      union all
      select case when r.published then 'Published World source editions' else 'World source drafts' end,false,r.scope='protected',
        concat_ws(':',r.id,v.key,d->>'version')
      from world_source_record v join world_source_release r on r.id=v.release_id
      cross join lateral jsonb_array_elements(v.dependencies) d
      where ${item.kind==="asset"} and d->>'kind'='asset' and d->>'id'=${item.id}
    )
    select label,count(*) filter(where active)::int active,count(*) filter(where not active)::int historical,
      count(*) filter(where private)::int protected,
      md5(string_agg(md5(key||active::text||private::text),'' order by key,active,private)) witness
    from pins group by label order by label`);
  return {usage:rows.rows.map(({label,active,historical,protected:protectedCount})=>({label,active,historical,protected:protectedCount})),
    pinWitness:rows.rows.map(row=>row.witness).join(":")};
}

export async function inspectOfficialArtwork(userId:string,input:ArtworkIdentity):Promise<ArtworkInspector> {
  await requireOfficialArtworkAdmin(db,userId);
  const row=await officialArtworkRow(db,input);
  const {asset,...item}=row;
  const {usage}=await officialArtworkUsage(db,input);
  if (item.status==="built-in") {
    const bodies=await compatibleBodies(asset);
    await requireOfficialArtworkAdmin(db,userId);
    return {item,asset,usage,owner:asset?.license.creator??"Serrian Tide",versions:[],bodies,kit:null};
  }
  const access=await collectionAccess(db,userId,item.collectionId,item.collectionVersion);
  const [owner]= (await db.execute<{name:string}>(sql`select name from "user" where id=${access.collection.ownerId}`)).rows;
  const versions=(await db.execute<ArtworkInspector["versions"][number]>(sql`
    select v.version "collectionVersion",(entry->>'version')::int version,p.version is not null published,v.created_at::text date
    from artwork_collection_version v
    left join artwork_publication p on p.collection_id=v.collection_id and p.version=v.version
    cross join lateral jsonb_array_elements(coalesce(v.manifest->${item.kind==="asset"?"assets":"constructions"},'[]')) entry
    where v.collection_id=${item.collectionId} and entry->>'id'=${item.id} order by v.version desc limit 25`)).rows;
  const definition=access.saved.manifest.version===2 ? access.saved.manifest.constructions.find(d=>d.id===item.id) : undefined;
  const kit=definition?{width:definition.document.width,height:definition.document.height,creator:definition.creator,source:definition.source,
    terms:definition.terms,preview:artworkPreviewUrl(item)}:null;
  const bodies=await compatibleBodies(asset);
  await requireOfficialArtworkAdmin(db,userId);
  return {item,asset,owner:owner?.name||"Artwork creator",usage,versions,bodies,kit};
}

async function compatibleBodies(asset:PackageAsset|null) {
  if (asset?.sprite?.kind!=="layer") return [];
  const registration=spriteRegistration(asset.sprite,asset);
  const filters=officialArtworkFilters.parse({category:"body",compatibility:asset.sprite.bodyFamily});
  const rows=await gallery(db,filters,undefined,false,asset);
  const bodies:ArtworkInspector["bodies"]=(await installedBundledSprites(db))
    .filter(source=>source.sprite.kind==="body"&&spriteRegistration(source.sprite,source)===registration)
    .map(source=>({name:source.name,image:bundledSpriteImage(source),slicing:source.slicing,sprite:source.sprite}));
  for (const row of rows) {
    if (!row.image || row.status==="archived") continue;
    const source=row.asset;
    if (source?.sprite?.kind==="body" && spriteRegistration(source.sprite,source)===registration) {
      bodies.push({name:source.name,image:row.image,slicing:source.slicing,sprite:source.sprite});
    }
  }
  return bodies;
}

export async function officialCollectionRows(tx:WorldConnection,userId:string,collectionId:string) {
  const access=await collectionAccess(tx,userId,collectionId);
  if (!access.collection.official) throw new WorldError("This official collection is unavailable.",404);
  const manifest=access.saved.manifest;
  const items:ArtworkIdentity[]=[
    ...manifest.assets.map(({id})=>({id,collectionId,kind:"asset" as const})),
    ...(manifest.version===2?manifest.constructions.map(({id})=>({id,collectionId,kind:"kit" as const})):[]),
  ];
  const found = new Map<string,GalleryData>();
  for (let page=0;page<Math.ceil(items.length/artworkGalleryPageSize);page++) {
    const rows=await gallery(tx,officialArtworkFilters.parse({collection:collectionId,page}),undefined,false);
    for (const row of rows.slice(0,artworkGalleryPageSize)) found.set(artworkItemKey(row),row);
  }
  const current=items.map(item=>{
    const row=found.get(artworkItemKey(item));
    if(!row) throw new WorldError("The official collection changed. Review it again.",409);
    return row;
  });
  const retained=(await tx.execute<{id:string;kind:"asset"|"kit";name:string;version:number;collectionVersion:number}>(sql`
    select distinct on (kind,id) id,kind,name,version,"collectionVersion" from (
      select entry->>'id' id,kind,entry->>'name' name,(entry->>'version')::int version,v.version "collectionVersion"
      from artwork_collection_version v
      cross join lateral (
        select entry,'asset' kind from jsonb_array_elements(v.manifest->'assets') entry
        union all select entry,'kit' from jsonb_array_elements(coalesce(v.manifest->'constructions','[]')) entry
      ) x where v.collection_id=${collectionId}
    ) editions order by kind,id,"collectionVersion" desc limit 513`)).rows;
  if(retained.length>512) throw new WorldError("This collection has too many historical entries for one complete review. Review individual artwork instead.",409);
  const history=retained.filter(row=>!found.has(artworkItemKey({...row,collectionId}))).map((row):GalleryData=>({
    ...row,collectionId,collection:manifest.collection.name,description:manifest.collection.description,
    status:access.collection.archived?"archived":"draft",collectionArchived:access.collection.archived,labels:[],compatibility:[],animated:false,rightsNeedReview:false,
    added:null,modified:null,asset:null,
    image:row.kind==="asset"?artworkImage(collectionId,row.collectionVersion,row.id,row.version):null,
  }));
  return [...current,...history].sort((a,b)=>a.name.localeCompare(b.name)||artworkItemKey(a).localeCompare(artworkItemKey(b)));
}
