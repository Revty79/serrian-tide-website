import "server-only";

import sharp from "sharp";
import {db} from "@/db";
import {bundledSpriteAsset, bundledSpriteReference, installedBundledSprites, readBundledSpriteImage} from "@/features/appearances/bundled-sprite-artwork";
import {spriteClip} from "@/features/appearances/sprite-artwork";
import {visibleSpriteBounds} from "@/features/appearances/sprite-visible-bounds";
import {bundledArtwork} from "@/features/map-rendering/bundled-artwork";
import {mapReader} from "@/features/map-rendering/map-document";
import {pixelMapExportOptions} from "@/features/map-rendering/pixel-map-export";
import {artworkCollectionImage, collectionAccess} from "./artwork-library-service";
import {readBuiltInPixelArtwork} from "./atlas-asset-storage";
import type {ArtworkIdentity} from "./official-artwork-model";
import {requireOfficialArtworkAdmin} from "./official-artwork-service";
import {renderPixelMapOutput} from "./pixel-map-export-render";
import {WorldError} from "./world-errors";

const thumbnails=new Map<string,Buffer>();
const maxThumbnails=192;
const maximumSheetPixels=16*1024*1024;

export async function officialArtworkPreview(userId:string,identity:ArtworkIdentity,collectionVersion:number,version:number,small:boolean) {
  await requireOfficialArtworkAdmin(db,userId);
  const key=JSON.stringify([identity,collectionVersion,version,small]);
  const cached=thumbnails.get(key);
  if(cached) {
    thumbnails.delete(key);
    thumbnails.set(key,cached);
    return cached;
  }
  let bytes:Buffer;
  const sprite=bundledSpriteAsset({collectionId:identity.collectionId,collectionVersion,assetId:identity.id,assetVersion:version});
  const environment=bundledArtwork.find(pack=>pack.id===identity.collectionId&&pack.version===collectionVersion&&pack.asset.id===identity.id&&pack.asset.version===version);
  const access=!sprite&&!environment?await collectionAccess(db,userId,identity.collectionId,collectionVersion):null;
  if (access && !access.collection.official) throw new WorldError("This official artwork is unavailable.",404);
  if (identity.kind==="kit") {
    const manifest=access?.saved.manifest;
    const kit=manifest?.version===2?manifest.constructions.find(d=>d.id===identity.id&&d.version===version):undefined;
    if (!kit) throw new WorldError("This exact kit is unavailable.",404);
    const {document,bodies}=kit;
    const assets=new Map<string,string>();
    let totalBytes=0;
    for (const pin of document.artwork) {
      const builtin=pin.id==="starter"||bundledArtwork.some(pack=>pack.id===pin.id&&pack.asset.version===pin.version);
      const data=builtin?await readBuiltInPixelArtwork(pin):await artworkCollectionImage(userId,identity.collectionId,collectionVersion,pin.id,pin.version);
      totalBytes+=data.length;
      if(totalBytes>16*1024*1024) throw new WorldError("This arrangement needs more than the preview can load. Open it from the collection workshop.",413);
      assets.set(pin.id,"data:image/png;base64,"+data.toString("base64"));
    }
    const options=pixelMapExportOptions.parse({mapId:kit.id,revision:kit.version,audience:"referee",
      area:{x:0,y:0,width:document.width,height:document.height},rendering:"detail",format:"png",layers:[],
      longEdge:small?256:768,quality:80,grid:false,labels:false,title:false,scale:false,legend:false,background:"transparent",
      paper:"Letter",orientation:"landscape",marginsMm:10,print:"fit",cellMm:10});
    const result=await renderPixelMapOutput({title:kit.name,document:{...document,geography:document.geography},reader:mapReader(document,bodies,String(kit.version),()=>""),assets,credits:[],recheck:async()=>{}},options);
    bytes=result.bytes;
  } else {
    const asset=sprite??environment?.asset??access?.saved.manifest.assets.find(row=>row.id===identity.id&&row.version===version);
    if(!asset) throw new WorldError("This exact artwork is unavailable.",404);
    if(sprite) {
      if (!(await installedBundledSprites(db)).some(item=>item.id===sprite.id&&item.version===sprite.version)) throw new WorldError("The built-in edition is unavailable.",404);
      bytes=await readBundledSpriteImage(bundledSpriteReference(sprite));
    } else if(environment) bytes=await readBuiltInPixelArtwork({id:asset.id,version:asset.version,...asset.slicing});
    else bytes=await artworkCollectionImage(userId,identity.collectionId,collectionVersion,identity.id,version);
    if (small) {
      const {columns,framePixels}=asset.slicing;
      const image=sharp(bytes,{limitInputPixels:maximumSheetPixels});
      if(asset.sprite) {
        const decoded=await image.ensureAlpha().raw().toBuffer({resolveWithObject:true});
        const frames=[...new Set([...spriteClip(asset.sprite,"south","idle").frames,...asset.sprite.clips.flatMap(clip=>clip.frames)])];
        const frame=frames.find(index=>visibleSpriteBounds(decoded.data,framePixels,columns,[index]));
        const bounds=frame===undefined?null:visibleSpriteBounds(decoded.data,framePixels,columns,[frame]);
        if(frame!==undefined&&bounds) {
          const {width,height,channels}=decoded.info;
          bytes=await sharp(decoded.data,{raw:{width,height,channels}}).extract({
            left:frame%columns*framePixels+bounds.left,top:Math.floor(frame/columns)*framePixels+bounds.top,
            width:bounds.right-bounds.left,height:bounds.bottom-bounds.top,
          }).resize({width:144,height:144,fit:"inside",kernel:"nearest"}).png().toBuffer();
        } else bytes=await sharp(bytes,{limitInputPixels:maximumSheetPixels}).resize({width:144,height:144,fit:"inside"}).png().toBuffer();
      } else bytes=await image.resize({width:144,height:144,fit:"inside",kernel:"nearest",withoutEnlargement:true}).png().toBuffer();
    }
  }
  if(small && bytes.length<=128*1024) {
    if(thumbnails.size>=maxThumbnails) thumbnails.delete(thumbnails.keys().next().value!);
    thumbnails.set(key,bytes);
  }
  await requireOfficialArtworkAdmin(db,userId);
  return bytes;
}
