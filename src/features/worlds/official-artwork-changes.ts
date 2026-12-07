import "server-only";

import {and, eq, inArray, sql} from "drizzle-orm";
import {z} from "zod";
import {db} from "@/db";
import {artworkCollection, artworkOperation} from "@/db/artwork-library-schema";
import {atlasAsset} from "@/db/world-asset-schema";
import {artworkPackage} from "@/features/map-rendering/artwork-package";
import {artworkQuota, collectionAccess, lockArtworkWriter, recordCollectionEdition} from "./artwork-library-service";
import {artworkItemKey, artworkReview, type ArtworkReviewRequest, type ArtworkReviewResult} from "./official-artwork-model";
import {officialArtworkRow, officialArtworkUsage, officialCollectionRows, requireOfficialArtworkAdmin} from "./official-artwork-service";
import type {WorldConnection} from "./world-access-service";
import {worldContentHash} from "./world-continuity-codec";
import {WorldError} from "./world-errors";

const mutation = z.discriminatedUnion("command",[
  z.object({command:z.literal("review"),review:artworkReview}).strict(),
  z.object({command:z.literal("confirm"),review:artworkReview,witness:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true),requestId:z.uuid()}).strict(),
  z.object({command:z.literal("organize"),collectionId:z.uuid(),revision:z.number().int().positive(),requestId:z.uuid(),
    name:z.string().trim().min(1).max(160),description:z.string().max(2000),tags:z.array(z.string().trim().min(1).max(80)).max(32)}).strict(),
]);

async function reviewedScope(tx:WorldConnection,userId:string,request:ArtworkReviewRequest):Promise<ArtworkReviewResult> {
  const collectionWide=request.action.endsWith("-collection");
  const archiving=request.action.startsWith("archive");
  const keys=request.items.map(artworkItemKey);
  if (new Set(keys).size!==keys.length || collectionWide && request.items.length!==1) {
    throw new WorldError("Review one collection or each selected artwork once.",400);
  }
  const ids=[...new Set(request.items.map(item=>item.collectionId))].sort();
  const collections=await tx.select().from(artworkCollection).where(and(inArray(artworkCollection.id,ids),eq(artworkCollection.official,true))).orderBy(artworkCollection.id);
  if (collections.length!==ids.length) throw new WorldError("Review uploaded official artwork. Built-in and private collections have their own controls.",404);
  if (collectionWide ? collections[0].archived===archiving : collections.some(row=>row.archived)) {
    throw new WorldError(collectionWide?"This collection already has the requested availability.":"Restore the containing collection before changing individual artwork.",409);
  }
  const rows=collectionWide?await officialCollectionRows(tx,userId,ids[0])
    : await Promise.all(request.items.map(item=>officialArtworkRow(tx,item,false)));
  if (!collectionWide && rows.some(row=>row.kind==="kit" || (row.status==="archived")===archiving)) {
    throw new WorldError("Review artwork that needs the requested change. Construction kits follow their collection's availability.",409);
  }
  if (!collectionWide) for (const row of rows) {
    if (!row.asset?.sprite && (await tx.execute(sql`select 1 from artwork_collection_asset
      where asset_id=${row.id} and collection_id<>${row.collectionId} limit 1`)).rows.length) {
      throw new WorldError("Some selected artwork also belongs to another collection. Change collection availability or review the selection again. Nothing was changed.",409);
    }
  }
  const items:ArtworkReviewResult["items"]=[];
  const checks=[];
  for (const {asset,...item} of rows) {
    const result=await officialArtworkUsage(tx,item);
    items.push({item,usage:result.usage});
    checks.push([item.collectionId,item.id,item.kind,item.version,item.status,item.rightsNeedReview,result.pinWitness,asset?.file.sha256??null]);
  }
  const witness=worldContentHash({userId,request,collections:collections.map(c=>[c.id,c.revision]),checks});
  return {witness,action:request.action,items};
}

export async function changeOfficialArtwork(userId:string,input:unknown) {
  const command=mutation.parse(input);
  await requireOfficialArtworkAdmin(db,userId,true);
  if (command.command==="review") {
    const result=await reviewedScope(db,userId,command.review);
    await requireOfficialArtworkAdmin(db,userId,true);
    return result;
  }
  return db.transaction(async tx=>{
    const actor=await lockArtworkWriter(tx,userId);
    if (!actor.admin) throw new WorldError("The official artwork library requires administrator access.",403);
    const hash=worldContentHash(command);
    const [prior]=await tx.select().from(artworkOperation).where(eq(artworkOperation.id,command.requestId));
    if (prior) {
      if (prior.actorId!==userId || prior.inputHash!==hash || !prior.result) throw new WorldError("This request has different saved details.",409);
      return prior.result;
    }
    await artworkQuota(tx,userId);
    let result;
    if (command.command==="organize") {
      const [collection]=await tx.select().from(artworkCollection).where(and(eq(artworkCollection.id,command.collectionId),eq(artworkCollection.official,true))).for("update");
      if (!collection || collection.revision!==command.revision) throw new WorldError("The collection changed. Open its latest version and try again.",409);
      const {saved}=await collectionAccess(tx,userId,collection.id,collection.headVersion);
      const next=artworkPackage.parse({...saved.manifest,collection:{...saved.manifest.collection,
        version:collection.headVersion+1,name:command.name,description:command.description,tags:command.tags}});
      await recordCollectionEdition(tx,userId,next,worldContentHash(next));
      await tx.update(artworkCollection).set({headVersion:next.collection.version,revision:collection.revision+1}).where(eq(artworkCollection.id,collection.id));
      await artworkQuota(tx,collection.ownerId);
      result={id:collection.id,version:next.collection.version};
    } else {
      const ids=[...new Set(command.review.items.map(item=>item.collectionId))].sort();
      const collections=await tx.select().from(artworkCollection).where(and(inArray(artworkCollection.id,ids),eq(artworkCollection.official,true))).orderBy(artworkCollection.id).for("update");
      if (collections.length!==ids.length) throw new WorldError("The review includes an unavailable official collection.",404);
      const collectionWide=command.review.action.endsWith("-collection");
      const idsToLock=collectionWide
        ? (await officialCollectionRows(tx,userId,ids[0])).filter(row=>row.kind==="asset").map(row=>row.id)
        : command.review.items.filter(item=>item.kind==="asset").map(item=>item.id);
      const locked=idsToLock.length?await tx.select().from(atlasAsset).where(inArray(atlasAsset.id,idsToLock)).orderBy(atlasAsset.id).for("update"):[];
      const scope=await reviewedScope(tx,userId,command.review);
      if (scope.witness!==command.witness) throw new WorldError("Artwork or its recorded usage changed. Open a fresh review before confirming.",409);
      const archiving=command.review.action.startsWith("archive");
      for (const collection of collections) {
        if (collectionWide) {
          await tx.update(artworkCollection).set({archived:archiving,revision:collection.revision+1}).where(eq(artworkCollection.id,collection.id));
        } else {
          const {saved,retiredSpriteIds}=await collectionAccess(tx,userId,collection.id,collection.headVersion);
          const selected=new Set(scope.items.filter(({item})=>item.collectionId===collection.id).map(({item})=>item.id));
          let version=collection.headVersion;
          if (saved.manifest.version===3) {
            const retired=new Set(retiredSpriteIds);
            for (const id of selected) {
              if (archiving) retired.add(id);
              else retired.delete(id);
            }
            const next=artworkPackage.parse({...saved.manifest,collection:{...saved.manifest.collection,version:++version},retiredSpriteIds:[...retired].sort()});
            await recordCollectionEdition(tx,userId,next,worldContentHash(next));
            await artworkQuota(tx,collection.ownerId);
          } else {
            if ([...selected].some(id=>!locked.some(row=>row.id===id))) throw new WorldError("Some artwork changed. Review the selection again.",409);
            for (const row of locked.filter(row=>selected.has(row.id))) {
              await tx.update(atlasAsset).set({archived:archiving,revision:row.revision+1}).where(eq(atlasAsset.id,row.id));
            }
          }
          await tx.update(artworkCollection).set({headVersion:version,revision:collection.revision+1}).where(eq(artworkCollection.id,collection.id));
        }
      }
      result={updated:scope.items.map(({item})=>({id:item.id,name:item.name})),archived:archiving};
    }
    await tx.insert(artworkOperation).values({id:command.requestId,actorId:userId,inputHash:hash,result});
    return result;
  });
}
