import "server-only";
import { bundledArtworkById, matchesBundledArtwork } from "@/features/map-rendering/bundled-artwork";
import { bundledSpriteAsset, installedBundledSprites, readBundledSpriteImage, reservedSpriteArtworkId } from "@/features/appearances/bundled-sprite-artwork";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { atlasAsset, atlasAssetVersion } from "@/db/world-asset-schema";
import { atlasPixelArtwork } from "@/db/world-pixel-map-schema";
import { atlasSource, atlasSourceReview } from "@/db/world-source-rights-schema";
import { artworkCollection, artworkCollectionVersion, artworkCollectionAsset, artworkGrant, artworkOperation, artworkLicenseReview, artworkPublication, type ArtworkStage } from "@/db/artwork-library-schema";
import { ARTWORK_LIMITS, artworkPackage, illustrationDimensions, type ArtworkPackage, type LibraryArtworkKind, type PackageAsset } from "@/features/map-rendering/artwork-package";
import { lockAdministratorRosterInTransaction } from "@/features/authorization/admin-roster-lock";
import { currentWorldUsageActor } from "./world-usage-service";
import { worldContentHash } from "./world-continuity-codec";
import { WorldError } from "./world-errors";
import type { WorldConnection, WorldTransaction } from "./world-access-service";
import { assetDigest } from "./atlas-asset-storage";
import { persistentArtworkStorage, preparePixelImage } from "./artwork-storage";
import { readArtworkZip, writeArtworkZip } from "./artwork-zip";
import { assetRightsId, assertSourceUse, rightsSources } from "./source-rights-store";

function unavailable():never { throw new WorldError("This artwork collection or exact version is unavailable.", 404); }
export async function artworkLibraryAvailable(tx: WorldConnection = db) { return !!(await tx.execute<{ ok: boolean }>(sql`select to_regclass('public.artwork_collection_asset') is not null ok`)).rows[0]?.ok; }
export async function spriteCollectionAvailable(tx: WorldConnection = db) { return !!(await tx.execute<{ ok: boolean }>(sql`select to_regprocedure('public.valid_sprite_collection_manifest(jsonb)') is not null ok`)).rows[0]?.ok; }
async function ready(tx: WorldConnection) { if (!await artworkLibraryAvailable(tx)) throw new WorldError("Artwork management requires reviewed migration 0174. Existing maps and artwork are preserved.", 409); }
async function actor(tx: WorldConnection, userId: string, write = false, privateSprite = false) { const a = await currentWorldUsageActor(tx, userId, write); if (write && !a.canCreate && !(privateSprite && a.roles.includes("player"))) throw new WorldError("This artwork action requires G.O.D. or administrator access. Players can manage their own private sprite collections.", 403); return a; }
export async function authorizeArtworkUpload(userId:string,official:boolean,privateSprite=false){const a=await actor(db,userId,true,privateSprite&&!official);await ready(db);if(official&&!a.admin)throw new WorldError("Official artwork uploads require administrator access.",403);}
export async function lockArtworkWriter(tx: WorldTransaction, userId: string, privateSprite = false) { await lockAdministratorRosterInTransaction(tx); await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update"); return actor(tx, userId, true, privateSprite); }
export async function artworkQuota(tx: WorldConnection, userId: string, add = 0, creatingStage=false, addMetadata=0) {
  const r=(await tx.execute<{bytes:string;reserved:string;versions:string;stages:string;metadata:string;operations:string}>(sql`
   with objects as (
    select o.value->>'sha256' hash,(o.value->>'bytes')::bigint bytes from atlas_asset a join atlas_asset_version v on v.asset_id=a.id cross join lateral jsonb_array_elements(v.objects) o(value) where a.owner_id=${userId}
    union all select f.value->>'sha256',(f.value->>'bytes')::bigint from artwork_operation p cross join lateral jsonb_each(p.stage->'files') f where p.actor_id=${userId}
   ),retained as(select hash,max(bytes) bytes from objects group by hash)
   select coalesce((select sum(bytes) from retained),0)::text bytes,
    coalesce((select sum(reserved_bytes) from artwork_operation where actor_id=${userId} and stage is null and result is null),0)::text reserved,
    (select count(*) from atlas_asset a join atlas_asset_version v on v.asset_id=a.id where a.owner_id=${userId})::text versions,
    (select count(*) from artwork_operation where actor_id=${userId} and result is null)::text stages,
    (coalesce((select sum(octet_length(stage::text)) from artwork_operation where actor_id=${userId}),0)+coalesce((select sum(octet_length(v.manifest::text)) from artwork_collection c join artwork_collection_version v on v.collection_id=c.id where c.owner_id=${userId}),0)+coalesce((select sum(octet_length(r.review::text)) from atlas_source_review r join artwork_license_review l on l.source_id=r.source_id and l.review_revision=r.revision where r.reviewer_id=${userId}),0))::text metadata,
    (select count(*) from artwork_operation where actor_id=${userId})::text operations`)).rows[0];
  if(Number(r.bytes)+Number(r.reserved)+add>ARTWORK_LIMITS.ownerBytes||Number(r.versions)>512||creatingStage&&Number(r.stages)>=32||Number(r.metadata)+addMetadata>ARTWORK_LIMITS.ownerMetadataBytes||Number(r.operations)>=ARTWORK_LIMITS.ownerOperations)throw new WorldError("The private artwork storage/history allowance is full. Retained versions and import files are preserved; review storage before preparing another collection.",413);
}
export async function collectionAccess(tx: WorldConnection, userId: string, collectionId: string, version?: number, use = false, lockHead = false) {
  const byId = tx.select().from(artworkCollection).where(eq(artworkCollection.id, collectionId));
  const [c] = await (lockHead ? byId.for("share") : byId); if (!c) unavailable();
  const administrator=c.official&&(await actor(tx,userId)).admin;
  const latestGrant = version === undefined && c.ownerId !== userId && !administrator && !c.official
    ? (await tx.execute<{ version: number }>(sql`
        select version from artwork_grant where collection_id=${c.id} and recipient_id=${userId}
        and access in ('view','use','use-and-export') order by (access<>'view') desc,version desc limit 1
      `)).rows[0]?.version : undefined;
  const v = version ?? (c.ownerId === userId || administrator ? c.headVersion : c.official ? c.publishedVersion : latestGrant);
  if (!v) unavailable();
  const [grant] = await tx.select().from(artworkGrant).where(and(eq(artworkGrant.collectionId, c.id), eq(artworkGrant.version, v), eq(artworkGrant.recipientId, userId)));
  const official = c.official && !!(await tx.select().from(artworkPublication).where(and(eq(artworkPublication.collectionId,c.id),eq(artworkPublication.version,v)))).length;
  const grantedUse = grant?.access === "use" || grant?.access === "use-and-export";
  if (c.ownerId !== userId && !official && !(administrator&&!use) && !grantedUse && (use || grant?.access !== "view")) unavailable();
  const [saved] = await tx.select().from(artworkCollectionVersion).where(and(eq(artworkCollectionVersion.collectionId, c.id), eq(artworkCollectionVersion.version, v))); if (!saved) unavailable();
  let retiredSpriteIds: string[] = [];
  if (saved.manifest.version === 3) {
    if (v === c.headVersion) retiredSpriteIds = saved.manifest.retiredSpriteIds ?? [];
    else {
      const [head] = await tx.select({ retired: sql<string[] | null>`${artworkCollectionVersion.manifest}->'retiredSpriteIds'` })
        .from(artworkCollectionVersion).where(and(eq(artworkCollectionVersion.collectionId, c.id), eq(artworkCollectionVersion.version, c.headVersion)));
      retiredSpriteIds = head?.retired ?? [];
    }
  }
  return {
    collection: c, saved, retiredSpriteIds, canUse: c.ownerId === userId || official || grantedUse,
    canExportSources: c.ownerId === userId || !c.archived && (official || grant?.access === "use-and-export"),
  };
}
/** A retained World use is independent of later catalog discovery/archive.
 * Revoked licensing decisions still fail in assertSourceUse. */
export async function pixelArtworkEntitled(tx: WorldConnection, userId: string, assetId: string, version: number, retainedWorldId?: string) {
  if (!await artworkLibraryAvailable(tx)) return false;
  const rows = (await tx.execute<{ id: string; version: number; archived:boolean }>(sql`select member.collection_id id,member.collection_version version,a.archived
    from artwork_collection_asset member join atlas_pixel_artwork p on p.asset_id=member.asset_id and p.version=member.asset_version
    join atlas_asset a on a.id=member.asset_id and (not a.archived or ${!!retainedWorldId})
    where member.asset_id=${assetId} and member.asset_version=${version} and not (p.manifest ? 'illustration') limit 128`)).rows;
  for (const r of rows) { try { const a = await collectionAccess(tx, userId, r.id, r.version, true); if (!r.archived && !a.collection.archived && !a.retiredSpriteIds.includes(assetId)) return true;if(retainedWorldId&&(await tx.execute(sql`select 1 from world_pixel_asset_use u join world_pixel_map m on m.id=u.map_id where m.world_id=${retainedWorldId} and u.asset_id=${assetId} and u.asset_version=${version} limit 1`)).rows.length)return true; } catch (e) { if (!(e instanceof WorldError) || e.status !== 404) throw e; } }
  return false;
}
export async function pixelArtworkSourceExportEntitled(tx: WorldConnection, userId: string, assetId: string, version: number) {
  if (!await artworkLibraryAvailable(tx)) return false;
  const rows = (await tx.execute<{ id: string; version: number }>(sql`
    select collection_id id,collection_version version from artwork_collection_asset
    where asset_id=${assetId} and asset_version=${version} limit 128
  `)).rows;
  for (const row of rows) {
    try {
      const access = await collectionAccess(tx,userId,row.id,row.version);
      if (access.canExportSources && access.saved.manifest.assets.some(asset=>asset.id===assetId&&asset.version===version&&asset.license.export)) return true;
    } catch (error) {
      if (!(error instanceof WorldError) || error.status !== 404) throw error;
    }
  }
  return false;
}
export async function listArtwork(userId: string, offset = 0, managed = false, search = "", use?:LibraryArtworkKind) {
  z.number().int().min(0).max(100000).parse(offset);
  const query = z.string().max(120).parse(search).trim().toLowerCase();
  const currentActor = await actor(db,userId);
  if (!await artworkLibraryAvailable()) return {ready:false,collections:[],hasMore:false};
  const illustration = use==="race"?"race":use==="creature-image"?"creature":use==="character-image"?"character":use==="item-image"?"item":null;
  const matchesUse = !use ? sql`true`
    : use==="kits" ? sql`jsonb_array_length(coalesce(v.manifest->'constructions','[]')) > 0`
    : sql`exists (select 1 from jsonb_array_elements(v.manifest->'assets') as asset where ${
      use==="maps" ? sql`asset ? 'mapImage'`
      : illustration ? sql`asset->>'illustration'=${illustration}`
      : use==="hair"||use==="facial-hair"||use==="clothing" ? sql`asset->'sprite'->>'component'=${use}`
      : use==="physical" ? sql`asset->'sprite'->>'component' in ('coloration','markings','tail','wings','ears','horns','crest','accessory')`
      : use==="body" ? sql`asset->'sprite'->>'kind'='body'`
      : use==="equipment" ? sql`asset->'sprite' ? 'equipment'`
      : use==="npc"||use==="form"||use==="creature" ? sql`asset->'sprite'->>'kind'='complete' and (
          asset->'tags' ? ${use==="npc"?"preset":use} or lower(asset->>'name') like ${use==="form"?"%form%":use==="npc"?"%npc%":"%creature%"})`
      : sql`not (asset ? 'illustration') and not (asset ? 'mapImage') and not (asset ? 'sprite') and ${
        use==="objects"||use==="tiles" ? sql`asset->>'kind'=${use==="objects"?"object-sheet":"tile-sheet"}`
        : sql`exists (select 1 from jsonb_array_elements(asset->'frames') frame where lower(frame->>'category') in (
            ${sql.join((use==="structures"?["architecture","buildings","walls","doors and windows","furniture"]:["terrain","mountains and relief","plants and trees","water","roads and paths"]).map(label=>sql`${label}`),sql`,`)}))`
      }`
    })`;
  const rows = (await db.execute<{id:string;version:number}>(sql`
    with eligible as (
      select c.id,c.created_at,
        case when c.owner_id=${userId} or c.official and ${managed&&currentActor.admin} then c.head_version
             when c.official then coalesce(c.published_version,g.version)
             else g.version end version
      from artwork_collection c
      left join lateral (
        select version from artwork_grant
        where collection_id=c.id and recipient_id=${userId} and access in ('view','use','use-and-export')
        order by (access<>'view') desc,version desc limit 1
      ) g on true
      where ${managed ? sql`(c.owner_id=${userId} or c.official and ${currentActor.admin})`
        : sql`not c.archived and (c.owner_id=${userId} or c.official and c.published_version is not null or g.version is not null)`}
    )
    select e.id,e.version from eligible e
    join artwork_collection_version v on v.collection_id=e.id and v.version=e.version
    where ${query?sql`position(${query} in lower(concat_ws(' ',v.manifest->'collection'->>'name',v.manifest->'collection'->>'genres',v.manifest->>'assets')))>0`:sql`true`}
    and ${matchesUse}
    order by e.created_at desc,e.id limit 25 offset ${offset}
  `)).rows;
  const collections = await Promise.all(rows.slice(0,24).map(async row=>{
    const a=await collectionAccess(db,userId,row.id,row.version);
    return {...a.collection,manifest:{...a.saved.manifest,assets:[],...(a.saved.manifest.version===2?{constructions:[]}:{})},
      canUse:a.canUse,canExportSources:a.canExportSources};
  }));
  await actor(db,userId);
  return {ready:true,collections,hasMore:rows.length>24};
}
export async function readArtworkCollection(userId:string,id:string,version?:number,historyOffset=0){
 const current=await actor(db,userId);await ready(db);z.number().int().min(0).max(100000).parse(historyOffset);if(version!==undefined)z.number().int().positive().max(1000000).parse(version);
 const a=await collectionAccess(db,userId,z.uuid().parse(id),version),managed=a.collection.ownerId===userId||a.collection.official&&current.admin;
 const rows=(await db.execute<{version:number}>(sql`select v.version from artwork_collection_version v where v.collection_id=${id} and (${managed} or ${a.collection.official} and exists(select 1 from artwork_publication p where p.collection_id=v.collection_id and p.version=v.version) or exists(select 1 from artwork_grant g where g.collection_id=v.collection_id and g.version=v.version and g.recipient_id=${userId} and g.access in ('view','use','use-and-export'))) order by v.version desc limit 25 offset ${historyOffset}`)).rows;
 const archivedAssets=(await db.execute<{id:string}>(sql`select a.id from atlas_asset a join artwork_collection_asset m on m.asset_id=a.id
   where m.collection_id=${id} and m.collection_version=${a.saved.version} and a.archived`)).rows;
 await actor(db,userId);return {...a.collection,manifest:a.saved.manifest,retiredSpriteIds:a.retiredSpriteIds,archivedAssetIds:archivedAssets.map(row=>row.id),canUse:a.canUse,canExportSources:a.canExportSources,versions:rows.slice(0,24).map(r=>r.version),hasMoreVersions:rows.length>24};
}
export async function artworkRecipient(userId:string,collectionId:string,version:number,username:string){const a=await actor(db,userId,true,true),access=await collectionAccess(db,userId,z.uuid().parse(collectionId),z.number().int().positive().parse(version));if(access.collection.ownerId!==userId&&!(access.collection.official&&a.admin)||!a.canCreate&&!isAppearanceCollection(access.saved.manifest))unavailable();const name=z.string().trim().min(1).max(64).parse(username),users=(await db.execute<{id:string;username:string}>(sql`select u.id,u.username from "user" u where lower(u.username)=lower(${name}) and exists(select 1 from user_role r where r.user_id=u.id and r.role in ('admin','god','player')) limit 2`)).rows;if(users.length!==1)throw new WorldError("Enter the exact username of an account eligible to use Worlds.",404);const recipient=users[0],[grant]=await db.select().from(artworkGrant).where(and(eq(artworkGrant.collectionId,collectionId),eq(artworkGrant.version,version),eq(artworkGrant.recipientId,recipient.id)));await actor(db,userId,true,isAppearanceCollection(access.saved.manifest)&&!access.collection.official);return {...recipient,revision:grant?.revision??0,access:grant?.access??null};}

/** Files are staged before a short database transaction. A failed transaction
 * cannot publish a half collection; unreferenced CAS files confer no authority. */
async function assertBundledArtworkNamespace(tx: WorldConnection, manifest: ArtworkPackage) {
  if (reservedSpriteArtworkId(manifest.collection.id) || manifest.assets.some(asset => reservedSpriteArtworkId(asset.id))) throw new WorldError("This identity belongs to the installed official starter sprites. Import a collection with its own IDs for new artwork.", 409);
  for(const art of manifest.assets){
    const bundled=bundledArtworkById(art.id);
    if(!bundled) continue;
    if(!matchesBundledArtwork({id:art.id,version:art.version,...art.slicing})||art.file.sha256!==bundled.asset.file.sha256){
      throw new WorldError("This asset ID belongs to built-in artwork. Use a distinct ID for different artwork or versions.",409);
    }
    // A private record at a bundled ID can prevent a later database update
    // from registering that ID. Keep any previously retained private record.
    const [retained]=await tx.select({id:atlasAsset.id}).from(atlasAsset).where(eq(atlasAsset.id,art.id));
    if(!retained) throw new WorldError(`${bundled.name} is a built-in collection. Choose it in Atlas when it is available on this server. A separate private package needs a different artwork ID.`,409);
  }
}

function isAppearanceCollection(manifest: ArtworkPackage) {
  return manifest.version === 3 || manifest.version === 1 && manifest.assets.every(asset => !!asset.illustration);
}

export async function previewArtworkImport(userId: string, requestId: string, manifestInput: unknown, files: ReadonlyMap<string, Buffer>, official: boolean, importOriginal: boolean) {
  const manifest = artworkPackage.parse(manifestInput);
  if (manifest.version === 3 && !await spriteCollectionAvailable()) throw new WorldError("This database still needs the sprite appearance migrations. Keep your file and retry the upload after the update.", 409);
  const privateSprite=isAppearanceCollection(manifest)&&!official;
  z.uuid().parse(requestId); const preliminary = await actor(db, userId, true, privateSprite); await ready(db); if (official && !preliminary.admin) throw new WorldError("Only administrators can manage official artwork.", 403);
  await assertBundledArtworkNamespace(db,manifest);
  if(manifest.version===2){if(!(await db.execute(sql`select 1 from pg_class where oid=to_regclass('public.world_pixel_construction_use')`)).rows.length)throw new WorldError("Construction libraries require the reviewed Atlas database update.",409);for(const d of manifest.constructions)for(const[hash,body]of Object.entries(d.bodies))if(worldContentHash(body)!==hash)throw new WorldError("A construction body failed its checksum.",400);}
if(Buffer.byteLength(JSON.stringify(manifest))>ARTWORK_LIMITS.manifestBytes)throw new WorldError("Package metadata exceeds 2 MiB.",413);const expected = new Set(manifest.assets.flatMap(a => [a.file.path, ...(a.render ? [a.render.path] : [])]));
  if (files.size !== expected.size || [...files.keys()].some(name => !expected.has(name))) throw new WorldError("The archive must contain exactly the manifest's declared images.", 400);
  const inputHash = worldContentHash({ manifest, official, importOriginal }), [previous] = await db.select().from(artworkOperation).where(eq(artworkOperation.id, requestId));
  if (previous) { if(!previous.stage)throw new WorldError("This import is preparing or was interrupted. Review retained imports, discard its reservation if necessary, then validate the original file again.",409);if (previous.actorId !== userId || previous.inputHash !== inputHash) throw new WorldError("This import request has different original details.", 409); return { id: previous.id, stage: previous.stage, completed: !!previous.result }; }
  if (official && manifest.version === 3) {
    for (const asset of manifest.assets) {
      if (asset.sprite?.movementStandard) continue;
      const retained = (await db.execute<{ retained: boolean }>(sql`
        select exists(
          select 1 from artwork_collection c
          join artwork_collection_asset a on a.collection_id=c.id
          join atlas_pixel_artwork p on p.asset_id=a.asset_id and p.version=a.asset_version
          where c.id=${manifest.collection.id} and c.official
            and p.asset_id=${asset.id} and p.version=${asset.version} and p.manifest=${JSON.stringify(asset)}::jsonb
        ) retained
      `)).rows[0]?.retained;
      if (!retained) throw new WorldError(`${asset.name} needs complete directional idle and movement frames for official sprite publication.`, 400);
    }
  }
  const reservation = manifest.assets.reduce((total, asset) => {
    const size = asset.illustration || asset.mapImage ? illustrationDimensions(asset.width, asset.height) : null;
    const pixels = size ? size.width * size.height : asset.slicing.columns * asset.slicing.rows * asset.slicing.framePixels ** 2;
    return total + asset.file.bytes + (asset.render?.bytes ?? Math.min(ARTWORK_LIMITS.imageBytes, pixels * 4 + 65536));
  }, 0);
  await db.transaction(async tx=>{const a=await lockArtworkWriter(tx,userId,privateSprite);if(official&&!a.admin)throw new WorldError("Administrator authority changed.",403);await artworkQuota(tx,userId,reservation,true);await tx.insert(artworkOperation).values({id:requestId,actorId:userId,inputHash,reservedBytes:reservation});});
  const stage: ArtworkStage = { manifest: structuredClone(manifest), files: {}, official, importOriginal },prepared:{type:import("./atlas-assets").AssetObject["type"];data:Buffer}[]=[],portableFiles=new Map<string,Buffer>();
  try{for (const [n, asset] of manifest.assets.entries()) {
    const raw = files.get(asset.file.path); if (!raw) throw new WorldError("A declared image is missing.", 400);
    const decoded = await preparePixelImage(asset, raw, asset.render ? files.get(asset.render.path) : undefined);
    stage.manifest.assets[n] = { ...asset, render: decoded.render };for(const object of decoded.objects){const path=object.type==="original"?asset.file.path:decoded.render.path;stage.files[path]={type:object.type,sha256:assetDigest(object.data),bytes:object.data.length};portableFiles.set(path,object.data);prepared.push(object);}
  }
  const manifestBytes=Buffer.from(JSON.stringify(stage.manifest));if(manifestBytes.length>ARTWORK_LIMITS.manifestBytes)throw new WorldError("Normalized package metadata exceeds 2 MiB.",413);portableFiles.set("manifest.json",manifestBytes);writeArtworkZip(portableFiles);
  await db.transaction(async tx => { const a = await lockArtworkWriter(tx, userId, privateSprite); if (official && !a.admin) throw new WorldError("Administrator authority changed. Your original import remains available for retry.", 403); const[pending]=await tx.select().from(artworkOperation).where(eq(artworkOperation.id,requestId)).for("update");if(!pending||pending.actorId!==userId||pending.result||pending.stage)throw new WorldError("This import reservation changed. Revalidate the original file.",409);if(Object.values(stage.files).reduce((n,o)=>n+o.bytes,0)>reservation)throw new WorldError("Image normalization exceeded its reserved allowance. Keep the original and split the package.",413);await artworkQuota(tx,userId,0,false,Buffer.byteLength(JSON.stringify(stage)));await tx.update(artworkOperation).set({stage}).where(eq(artworkOperation.id,requestId)); await actor(tx, userId, true, privateSprite); });await persistentArtworkStorage.put(prepared);await actor(db,userId,true,privateSprite);return { id: requestId, stage, completed: false };
  }catch(error){await db.transaction(async tx=>{await lockArtworkWriter(tx,userId,privateSprite);const[pending]=await tx.select().from(artworkOperation).where(eq(artworkOperation.id,requestId)).for("update");if(pending&&!pending.result&&!pending.stage)await tx.update(artworkOperation).set({result:{failed:true,message:"Import preparation failed; retain the original file and validate a new preview."}}).where(eq(artworkOperation.id,requestId));}).catch(()=>{/* Retained reservation remains visible for explicit discard after interruption. */});throw error;}
}
export async function previewArtworkZip(userId: string, id: string, bytes: Buffer, official: boolean, original: boolean) {
  await actor(db,userId,true,!official);await ready(db);let files: Map<string, Buffer>; try { files = readArtworkZip(bytes); } catch (e) { throw new WorldError(e instanceof Error ? e.message : "This artwork ZIP is invalid.", 400); }
  const manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(files.get("manifest.json"))); files.delete("manifest.json"); return previewArtworkImport(userId, id, manifest, files, official, original);
}
export async function previewArtworkUpdate(userId:string,requestId:string,collectionId:string,input:unknown,original:boolean,replacement?:{assetId:string;bytes:Buffer}){
 const current=await collectionAccess(db,userId,z.uuid().parse(collectionId)),edited=artworkPackage.parse(input);
 const a=await actor(db,userId,true,!current.collection.official&&isAppearanceCollection(current.saved.manifest)&&isAppearanceCollection(edited));
 if(current.collection.ownerId!==userId&&!(current.collection.official&&a.admin))unavailable();
 if(edited.collection.id!==collectionId||edited.collection.version!==current.collection.headVersion+1||edited.assets.length!==current.saved.manifest.assets.length)throw new WorldError("Retain this collection's identities and advance exactly one version. Use a complete portable package to add or remove assets.",409);
 const files=new Map<string,Buffer>();let total=0;
 for(const asset of edited.assets){const previous=current.saved.manifest.assets.find(p=>p.id===asset.id);if(!previous||![previous.version,previous.version+1].includes(asset.version))throw new WorldError("Retain the original asset IDs and explicit versions when updating a collection.",409);
  if(replacement?.assetId===asset.id){if(asset.version!==previous.version+1||asset.render)throw new WorldError("A replacement image needs a new asset version and fresh normalization.",409);files.set(asset.file.path,replacement.bytes);total+=replacement.bytes.length;continue;}
  if(worldContentHash({file:asset.file,render:asset.render,width:asset.width,height:asset.height,slicing:asset.slicing})!==worldContentHash({file:previous.file,render:previous.render,width:previous.width,height:previous.height,slicing:previous.slicing}))throw new WorldError("Upload a replacement image or complete package before changing image bytes or slicing.",409);
  const[v]=await db.select().from(atlasAssetVersion).where(and(eq(atlasAssetVersion.assetId,previous.id),eq(atlasAssetVersion.version,previous.version)));if(!v)unavailable();
  for(const f of [previous.file,previous.render!]){const object=v.objects.find(o=>o.sha256===f.sha256&&o.bytes===f.bytes);if(!object)unavailable();const bytes=await persistentArtworkStorage.read(object);files.set(f.path,bytes);total+=bytes.length;}
 }
 if(total>ARTWORK_LIMITS.packageBytes)throw new WorldError("The complete update exceeds 64 MiB. Retain it and split the collection.",413);
 return previewArtworkImport(userId,requestId,edited,files,current.collection.official,original);
}
const libraryCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("commit"), requestId: z.uuid(), previewId: z.uuid(), manifest: artworkPackage }).strict(),
  z.object({ action: z.literal("discard"), requestId: z.uuid(), previewId: z.uuid() }).strict(),
  z.object({ action: z.literal("publish"), requestId: z.uuid(), collectionId: z.uuid(), revision: z.number().int().positive(), version: z.number().int().positive(), reviewedLicense: z.literal(true) }).strict(),
  z.object({ action: z.literal("archive"), requestId: z.uuid(), collectionId: z.uuid(), revision: z.number().int().positive(), archived: z.boolean() }).strict(),
  z.object({ action: z.literal("sprite-availability"), requestId: z.uuid(), collectionId: z.uuid(), revision: z.number().int().positive(), assetId: z.uuid(), available: z.boolean() }).strict(),
  z.object({ action: z.literal("grant"), requestId: z.uuid(), collectionId: z.uuid(), version: z.number().int().positive(), recipientId: z.string().min(1).max(255), revision: z.number().int().nonnegative(), access: z.enum(["view", "use", "use-and-export", "revoked"]) }).strict(),
]);
async function licenseReview(tx: WorldTransaction, userId: string, asset: PackageAsset, requestId: string) {
  const l = asset.license;
  if (l.cost === "unknown" || !l.terms.trim() || !l.display || !l.modify || !l.recipients || !l.export || !l.copyright.trim() || !l.credits.trim()) throw new WorldError("Publication requires an explicit complete license covering display, modification, recipients and editable export, with copyright and mandatory notices. Unknown costs cannot be approved.", 409);
  const sourceId = await assetRightsId(tx, asset.id, asset.version), prior = (await tx.execute<{ revision: number }>(sql`select revision from atlas_source_review where source_id=${sourceId} order by revision desc limit 1`)).rows[0], revision = (prior?.revision ?? 0) + 1;
  const review = { decision: "approved" as const, classification: "special-review" as const, reason: "Explicit image-only licensed-artwork review; original costs and terms retained.", evidence: l.terms, uses: ["display", "modify", "customer-access", "digital-images", "print", "editable-data"] as const, credits: l.credits, serviceVerified: true, upstreamVerified: true, noCostVerified: l.cost === "no-cost", outputVerified: true, recipientRightsVerified: true };
  await tx.insert(atlasSourceReview).values({ sourceId, revision, reviewerId: userId, requestId: randomUUID(), inputHash: worldContentHash({ requestId, asset, review }), review: { ...review, uses: [...review.uses] } });
  await tx.insert(artworkLicenseReview).values({ assetId: asset.id, version: asset.version, sourceId, reviewRevision: revision, originalHash: asset.file.sha256, license: l });
}
export async function recordCollectionEdition(tx: WorldTransaction, userId: string, manifest: ArtworkPackage, hash: string) {
  const { id: collectionId, version: collectionVersion } = manifest.collection;
  await tx.insert(artworkCollectionVersion).values({ collectionId, version: collectionVersion, authorId:userId, manifest, contentHash:hash });
  if (manifest.assets.length) await tx.insert(artworkCollectionAsset).values(manifest.assets.map(asset => ({ collectionId, collectionVersion, assetId:asset.id, assetVersion:asset.version })));
}

async function installStage(tx: WorldTransaction, userId: string, stage: ArtworkStage, edited: ArtworkPackage, administrator:boolean) {
  await assertBundledArtworkNamespace(tx,edited);
  const original = stage.manifest;
  if ((edited.version===3)!==(original.version===3) || isAppearanceCollection(edited)!==isAppearanceCollection(original) || edited.collection.id !== original.collection.id || edited.collection.version !== original.collection.version || edited.assets.length !== original.assets.length || worldContentHash(edited.dependencies) !== worldContentHash(original.dependencies)) throw new WorldError("Retain the preview's exact IDs, versions and dependencies. Prepare a new preview for changed image content.", 409);
  for (const a of edited.assets) { const p = original.assets.find(v => v.id === a.id); if (!p || worldContentHash({ file: a.file, render: a.render, width: a.width, height: a.height, slicing: a.slicing, version: a.version, kind:a.kind, sprite:a.sprite??null, mapImage:a.mapImage??null, illustration:a.illustration??null }) !== worldContentHash({ file: p.file, render: p.render, width: p.width, height: p.height, slicing: p.slicing, version: p.version, kind:p.kind, sprite:p.sprite??null, mapImage:p.mapImage??null, illustration:p.illustration??null })) throw new WorldError("Artwork use or slicing changed after preview. Validate again before importing.", 409); }
  const [existing] = await tx.select().from(artworkCollection).where(eq(artworkCollection.id, edited.collection.id)).for("update");
  if (existing && (existing.ownerId !== userId && !(existing.official&&administrator) || existing.official !== stage.official)) unavailable();
  if(edited.version===2){
   if(!(await tx.execute(sql`select 1 from pg_class where oid=to_regclass('public.world_pixel_construction_use')`)).rows.length)throw new WorldError("Construction library update is required.",409);
   for(const d of edited.constructions){
    for(const[hash,body]of Object.entries(d.bodies))if(worldContentHash(body)!==hash)throw new WorldError("A construction body failed its checksum.",400);
    const prior=(await tx.execute<{definition:unknown}>(sql`select d definition from artwork_collection_version v cross join lateral jsonb_array_elements(coalesce(v.manifest->'constructions','[]')) d where v.collection_id=${edited.collection.id} and d->>'id'=${d.id} order by (d->>'version')::int desc limit 1`)).rows[0]?.definition as typeof d|undefined;
    if(prior&&(d.version<prior.version||d.version===prior.version&&worldContentHash(d)!==worldContentHash(prior)||d.version>prior.version+1))throw new WorldError("Construction versions are immutable. Retain the exact version or advance by one.",409);
   }
  }
  const hash = worldContentHash(edited), [prior] = await tx.select().from(artworkCollectionVersion).where(and(eq(artworkCollectionVersion.collectionId, edited.collection.id), eq(artworkCollectionVersion.version, edited.collection.version)));
  if (prior) { if (prior.contentHash !== hash) throw new WorldError("This immutable collection ID/version already contains different content. Increase the collection version; existing maps are preserved.", 409); return { id: edited.collection.id, version: edited.collection.version, repeated: true }; }
  if (existing && edited.collection.version > existing.headVersion) {
    const { retiredSpriteIds } = await collectionAccess(tx,userId,existing.id,existing.headVersion);
    const nextRetired = edited.version === 3 ? edited.retiredSpriteIds ?? [] : [];
    if (worldContentHash([...retiredSpriteIds].sort()) !== worldContentHash([...nextRetired].sort())) {
      throw new WorldError("This update changes which sprites were retired. Prepare the update from the current collection. Use Restore sprite to make artwork available again.",409);
    }
  }
  await artworkQuota(tx,userId);
  const count=(await tx.execute<{n:string;metadata:string}>(sql`select (select count(*) from atlas_asset a join atlas_asset_version v on v.asset_id=a.id where a.owner_id=${userId})::text n,coalesce((select sum(octet_length(v.manifest::text)) from artwork_collection c join artwork_collection_version v on v.collection_id=c.id where c.owner_id=${userId}),0)::text metadata`)).rows[0];
  if(Number(count.n)>512||Number(count.metadata)+Buffer.byteLength(JSON.stringify(edited))>64*1024*1024)throw new WorldError("This import exceeds the owner's 512-version or 64 MiB collection-metadata allowance.",413);
  if (!existing) await tx.insert(artworkCollection).values({ id: edited.collection.id, ownerId: userId, official: stage.official, revision: 1, headVersion: edited.collection.version });
  for (const asset of edited.assets) {
    const [head] = await tx.select().from(atlasAsset).where(eq(atlasAsset.id, asset.id)).for("update");
    if (head && head.ownerId !== userId && !(existing?.official&&administrator&&(await tx.select().from(artworkCollectionAsset).where(and(eq(artworkCollectionAsset.collectionId,existing.id),eq(artworkCollectionAsset.assetId,asset.id)))).length)) unavailable();
    const [priorAsset] = await tx.select().from(atlasPixelArtwork).where(and(eq(atlasPixelArtwork.assetId, asset.id), eq(atlasPixelArtwork.version, asset.version)));
    if (priorAsset) { if (worldContentHash(priorAsset.manifest) !== worldContentHash(asset)) throw new WorldError("An existing immutable artwork ID/version has different metadata or bytes.", 409); continue; }
    const versionOwner=head?.ownerId??userId;
    const ownerVersions=(await tx.execute<{n:string}>(sql`select count(*)::text n from atlas_asset a join atlas_asset_version v on v.asset_id=a.id where a.owner_id=${versionOwner}`)).rows[0];
    if(Number(ownerVersions.n)>=512)throw new WorldError("This artwork owner's 512 retained-version allowance is full. Existing versions remain available.",413);
    const objects = [stage.files[asset.file.path], stage.files[asset.render!.path]];
    for (const object of objects) { if (!object) throw new WorldError("A staged artwork object is unavailable. Revalidate the original package.", 409); await persistentArtworkStorage.read(object); }
    if (!head) await tx.insert(atlasAsset).values({ id: asset.id, ownerId: userId, revision: 1, headVersion: asset.version }); else await tx.update(atlasAsset).set({ revision: head.revision + 1, headVersion: Math.max(head.headVersion,asset.version) }).where(eq(atlasAsset.id, asset.id));
    await tx.insert(atlasAssetVersion).values({ assetId: asset.id, version: asset.version, filename: asset.file.path.split("/").pop()!, format: /\.png$/.test(asset.file.path) ? "png" : /\.webp$/.test(asset.file.path) ? "webp" : "jpeg", width: asset.width, height: asset.height, bytes: asset.file.bytes, objects, metadata: { purpose: "symbol", name: asset.name, description: edited.collection.description.slice(0,2000), category: asset.frames[0].category.slice(0,60), tags: asset.tags.slice(0,24).map(t=>t.slice(0,40)), genres: ["general"], scales: ["world","regional","town","building","interior","underground","craft","deck"], source: asset.license.source.slice(0,500), license: asset.license.name.slice(0,500), attribution: asset.license.credits.slice(0,1000) } });
    await tx.insert(atlasPixelArtwork).values({ assetId: asset.id, version: asset.version, framePixels: asset.slicing.framePixels, columns: asset.slicing.columns, rows: asset.slicing.rows, manifest: asset });
    await tx.insert(atlasSource).values({ id: randomUUID(), ownerId: userId, subjectKind: "asset", subjectId: asset.id, subjectVersion: String(asset.version), original: stage.importOriginal, evidence: { classification: stage.importOriginal ? "original" : "special-review", provider: asset.license.creator, dataset: asset.name, edition: String(asset.version), sourceUrl: asset.license.url, license: asset.license.name, licenseUrl: asset.license.url, fileSha256: asset.file.sha256, retrievedAt: new Date().toISOString(), termsEvidence: asset.license.terms || "Awaiting review", serviceTerms: asset.license.terms || "Awaiting review", upstream: asset.license.source || asset.license.creator, cost: asset.license.cost, requiredCredits: asset.license.credits, modifications: asset.mapImage?"Private original with upright, aspect-preserving Atlas preview.":"Website-normalized inert PNG with exact recorded slicing and nearest-neighbor scaling.", exceptions: "No automatic entitlement; image-specific publication review required." } });
  }
  await recordCollectionEdition(tx,userId,edited,hash);
  if (existing) await tx.update(artworkCollection).set({ revision: existing.revision + 1, headVersion: Math.max(existing.headVersion,edited.collection.version) }).where(eq(artworkCollection.id, existing.id));
  if(existing&&existing.ownerId!==userId)await artworkQuota(tx,existing.ownerId);
  return { id: edited.collection.id, version: edited.collection.version, repeated: false };
}
export async function changeArtwork(userId: string, input: unknown) {
  const c = libraryCommand.parse(input), hash = worldContentHash(c); await actor(db, userId, true, true); await ready(db);
  return db.transaction(async tx => {
    const a = await lockArtworkWriter(tx, userId, true), [retry] = await tx.select().from(artworkOperation).where(eq(artworkOperation.id, c.requestId));
    if (retry) { if (retry.actorId !== userId || retry.inputHash !== hash || !retry.result) throw new WorldError("This retained request has different original details.", 409); return retry.result; }
    if(c.action!=="discard")await artworkQuota(tx,userId);
    let result: unknown;
    if (c.action === "commit" || c.action === "discard") {
      const [preview] = await tx.select().from(artworkOperation).where(eq(artworkOperation.id, c.previewId)).for("update"); if (!preview || preview.actorId !== userId || c.action!=="discard"&&!preview.stage || preview.result) throw new WorldError("This import preview is unavailable or already finished. Reload its collection before retrying.", 409);
      if (preview.stage?.official && !a.admin) throw new WorldError("Only administrators can import official collections.", 403);
      if (!a.canCreate && preview.stage && !isAppearanceCollection(preview.stage.manifest)) throw new WorldError("Players can manage their own private appearance artwork.", 403);
      result = c.action === "discard" ? { discarded: true } : await installStage(tx, userId, preview.stage!, c.manifest,a.admin);
      await tx.update(artworkOperation).set({ result }).where(eq(artworkOperation.id, preview.id));
    } else {
      const [head] = await tx.select().from(artworkCollection).where(eq(artworkCollection.id, c.collectionId)).for("update"); if (!head || head.ownerId !== userId && !(head.official&&a.admin) || head.official && !a.admin) unavailable();
      if (!a.canCreate && !isAppearanceCollection((await collectionAccess(tx, userId, head.id, "version" in c ? c.version : head.headVersion)).saved.manifest)) throw new WorldError("Players can manage their own private appearance artwork.", 403);
      if (c.action === "grant") {
        const { saved } = await collectionAccess(tx, userId, head.id, c.version, true);
        if (c.access === "use-and-export" && !(await tx.execute<{ready:boolean}>(sql`select exists (select 1 from pg_constraint where conrelid='public.artwork_grant'::regclass and conname='artwork_grant_access' and position('use-and-export' in pg_get_constraintdef(oid))>0) ready`)).rows[0].ready) {
          throw new WorldError("Source package sharing requires the reviewed Atlas database update.", 409);
        }
        if(c.access!=="revoked"&&saved.manifest.version===2&&saved.manifest.constructions.some(d=>!d.recipients||!d.export))throw new WorldError("Review exact construction recipient/export rights before sharing.",409);
        if(c.access!=="revoked")for (const asset of saved.manifest.assets){const id=await assetRightsId(tx,asset.id,asset.version);if(!(await rightsSources(tx,[id]))[0]?.libraryLicense)throw new WorldError("Review exact-version recipient and export licensing before sharing artwork with another account.",409);await assertSourceUse(tx,id,["display","customer-access","editable-data"]);}
        const [grant] = await tx.select().from(artworkGrant).where(and(eq(artworkGrant.collectionId, head.id), eq(artworkGrant.version, c.version), eq(artworkGrant.recipientId, c.recipientId))).for("update");
        if ((grant?.revision ?? 0) !== c.revision) throw new WorldError("This recipient grant changed. Reload before updating it.", 409);
        if (grant) await tx.update(artworkGrant).set({ access: c.access, revision: c.revision + 1, issuerId: userId }).where(and(eq(artworkGrant.collectionId, head.id), eq(artworkGrant.version, c.version), eq(artworkGrant.recipientId, c.recipientId))); else await tx.insert(artworkGrant).values({ collectionId: head.id, version: c.version, recipientId: c.recipientId, issuerId: userId, revision: 1, access: c.access });
        result = { id: head.id, grantRevision: c.revision + 1 };
      } else {
        if (head.revision !== c.revision) throw new WorldError("The collection changed. Reload before updating it.", 409);
        if (head.official && (c.action === "archive" || c.action === "sprite-availability")) {
          throw new WorldError("Review official artwork and its recorded usage in the Admin gallery before changing availability.",409);
        }
        if (c.action === "sprite-availability") {
          const { saved, retiredSpriteIds } = await collectionAccess(tx,userId,head.id,head.headVersion);
          if (head.archived || saved.manifest.version !== 3 || !saved.manifest.assets.some(asset => asset.id === c.assetId)) unavailable();
          const next = retiredSpriteIds.filter(id=>id!==c.assetId);
          if (!c.available) next.push(c.assetId);
          const version = head.headVersion + 1;
          const edition = { ...saved.manifest, collection:{ ...saved.manifest.collection,version } };
          if (next.length) edition.retiredSpriteIds = next.sort();
          else delete edition.retiredSpriteIds;
          const updated = artworkPackage.parse(edition);
          await recordCollectionEdition(tx,userId,updated,worldContentHash(updated));
          await tx.update(artworkCollection).set({headVersion:version,revision:head.revision+1}).where(eq(artworkCollection.id,head.id));
          if (head.ownerId !== userId) await artworkQuota(tx,head.ownerId);
        } else if (c.action === "publish") {
          if (head.archived) throw new WorldError("Restore this collection before publishing a version.",409);
          const { saved } = await collectionAccess(tx, userId, head.id, c.version);
          if(saved.manifest.version===2&&saved.manifest.constructions.some(d=>!d.display||!d.modify||!d.recipients||!d.export))throw new WorldError("Publication requires explicit display, modification, recipient and export rights for each construction definition.",409);
          if(!a.admin){if(head.official)throw new WorldError("Official publication requires administrator access.",403);for(const asset of saved.manifest.assets){const s=(await rightsSources(tx,[await assetRightsId(tx,asset.id,asset.version)]))[0];if(!s.original||s.ownerId!==userId||s.parentIds.length||asset.license.cost!=="no-cost"||s.reviews[0]&&s.reviews[0].decision!=="approved")throw new WorldError("You can explicitly license your own original private artwork. External, purchased, derived or held material requires administrator review.",403);}}
          for (const asset of saved.manifest.assets) await licenseReview(tx, userId, asset, c.requestId);
          await tx.insert(artworkPublication).values({collectionId:head.id,version:c.version,requestId:c.requestId}).onConflictDoNothing();
          await tx.update(artworkCollection).set({ publishedVersion: c.version, revision: head.revision + 1 }).where(eq(artworkCollection.id, head.id));
        } else await tx.update(artworkCollection).set({ archived: c.archived, revision: head.revision + 1 }).where(eq(artworkCollection.id, head.id));
        result = { id: head.id, revision: head.revision + 1 };
      }
    }
    await tx.insert(artworkOperation).values({ id: c.requestId, actorId: userId, inputHash: hash, result }); if(c.action!=="discard")await artworkQuota(tx,userId); await actor(tx, userId, true,!a.canCreate); return result;
  });
}
export async function exportArtwork(userId: string, collectionId: string, version?: number) {
  await actor(db, userId);
  await ready(db);
  const access = await collectionAccess(db, userId, collectionId, version);
  if (!access.canExportSources) throw new WorldError("Source package export is unavailable for this account. The creator must grant export for this exact version.", 403);
  const { saved } = access;
  const files = new Map<string, Buffer>();
  if(saved.manifest.version===2&&saved.manifest.constructions.some(d=>!d.export))throw new WorldError("A construction definition does not permit portable export.",403);
  for (const asset of saved.manifest.assets) { if (!asset.license.export) throw new WorldError("This artwork license does not permit portable editable export.", 403); await assertSourceUse(db, await assetRightsId(db, asset.id, asset.version), ["display", "editable-data"]); const [v] = await db.select().from(atlasAssetVersion).where(and(eq(atlasAssetVersion.assetId, asset.id), eq(atlasAssetVersion.version, asset.version))); if (!v) unavailable(); for (const f of [asset.file, asset.render!]) { const object = v.objects.find(o => o.sha256 === f.sha256 && o.bytes === f.bytes); if (!object) unavailable(); files.set(f.path, await persistentArtworkStorage.read(object)); } }
  files.set("manifest.json", Buffer.from(JSON.stringify(saved.manifest, null, 2) + "\n")); await actor(db, userId);
  if (!(await collectionAccess(db, userId, collectionId, saved.version)).canExportSources) unavailable();
  for (const asset of saved.manifest.assets) await assertSourceUse(db, await assetRightsId(db, asset.id, asset.version), ["display", "editable-data"]);
  return writeArtworkZip(files);
}
export async function pendingArtwork(userId:string) {
  const current=await actor(db,userId,true,true);await ready(db);
  const rows=await db.select({id:artworkOperation.id,stage:artworkOperation.stage}).from(artworkOperation)
    .where(and(eq(artworkOperation.actorId,userId),sql`${artworkOperation.result} is null`)).limit(32);
  return current.canCreate ? rows : rows.filter(row=>!row.stage || !row.stage.official && isAppearanceCollection(row.stage.manifest));
}
export async function artworkPreviewImage(userId:string,previewId:string,assetId:string){await actor(db,userId,true,true);const [p]=await db.select().from(artworkOperation).where(and(eq(artworkOperation.id,z.uuid().parse(previewId)),eq(artworkOperation.actorId,userId)));const a=p?.stage?.manifest.assets.find(a=>a.id===assetId),o=a?.render&&p?.stage?.files[a.render.path];if(!o)unavailable();const privateSprite=!!p.stage&&!p.stage.official&&isAppearanceCollection(p.stage.manifest);await actor(db,userId,true,privateSprite);const data=await persistentArtworkStorage.read(o);await actor(db,userId,true,privateSprite);return data;}
export async function artworkCollectionImage(userId:string,collectionId:string,collectionVersion:number|undefined,assetId:string,assetVersion:number){
 if(reservedSpriteArtworkId(collectionId)||reservedSpriteArtworkId(assetId)){
  await actor(db,userId);
  const ref={collectionId,collectionVersion:collectionVersion??1,assetId,assetVersion};
  if(!bundledSpriteAsset(ref)||!(await installedBundledSprites(db)).some(asset=>asset.id===assetId))unavailable();
  const image=await readBundledSpriteImage(ref);
  await actor(db,userId);
  return image;
 }
 const current=await actor(db,userId),a=await collectionAccess(db,userId,collectionId,collectionVersion),asset=a.saved.manifest.assets.find(a=>a.id===assetId&&a.version===assetVersion);if(!asset)unavailable();
 // Official administrators need an inspection preview before approval. This
 // grants no World delivery, export, recipient use or private-library access.
 if(a.collection.ownerId!==userId&&!(a.collection.official&&current.admin))await assertSourceUse(db,await assetRightsId(db,assetId,assetVersion),["display"]);
 const data=await readPixelArtworkObject(assetId,assetVersion);await collectionAccess(db,userId,collectionId,a.saved.version);const finalActor=await actor(db,userId);
 if(a.collection.ownerId!==userId&&!(a.collection.official&&finalActor.admin))await assertSourceUse(db,await assetRightsId(db,assetId,assetVersion),["display"]);
 return data;
}
export async function readPixelArtworkObject(assetId:string,version:number){const [row]=await db.select().from(atlasAssetVersion).where(and(eq(atlasAssetVersion.assetId,z.uuid().parse(assetId)),eq(atlasAssetVersion.version,z.number().int().positive().parse(version))));const pixel=row?.objects.find(o=>o.type==="pixel");if(!pixel)unavailable();return persistentArtworkStorage.read(pixel);}
