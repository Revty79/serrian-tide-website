import "server-only";
import sharp,{type OverlayOptions} from "sharp";
import {db} from "@/db";
import {readAppearance,readAppearanceImage} from "@/features/appearances/appearance-service";
import {resolveSpriteComposition,spriteFrame,spriteReferenceKey} from "@/features/appearances/sprite-appearance";
import {bundledSpriteAsset,readBundledSpriteImage} from "@/features/appearances/bundled-sprite-artwork";
import {resolveSpriteArtwork} from "@/features/appearances/sprite-library-service";
import {assetRightsId,assertSourceUse} from "@/features/worlds/source-rights-store";
import {readPixelArtworkObject} from "@/features/worlds/artwork-library-service";
import {ensure} from "@/features/tabletop-session/authority";
import type {Spot} from "./model";

export type Pose={owner:string;id:number;facing:Spot["facing"];revision:number};

// The browser never gets a source sheet, equipment IDs, inventory, alternative
// forms or artwork references. Only flatten publicly displayable, pinned
// artwork after a current Scene visibility check.
async function composition(p:Pose){
  const saved=await readAppearance(p.owner,{kind:"character",id:p.id});
  const doc=saved.document;
  ensure(saved.revision===p.revision&&doc&&"primary" in doc&&doc.primary);
  const base=resolveSpriteComposition(doc.primary,new Map(saved.assets.map(a=>[spriteReferenceKey(a.ref),a])));
  const worn=saved.equipped.flatMap(item=>item.artwork);
  return {layers:[...base,...worn],worn:new Set(worn.map(a=>spriteReferenceKey(a.ref)))};
}
export async function renderPose(p:Pose){
  const {layers,worn}=await composition(p);
  const frames=[spriteFrame(layers,p.facing,"idle",0),spriteFrame(layers,p.facing,"move",0),spriteFrame(layers,p.facing,"move",180)];
  const size=frames[0][0].pixels;
  const sheets=new Map<string,Buffer>(),parts:OverlayOptions[]=[];
  for(const [i,frame] of frames.entries())for(const {ref,x,y,pixels} of frame){
    const key=spriteReferenceKey(ref);
    ensure(size===pixels);
    let sheet=sheets.get(key);
    if(!sheet){
      const bundled=bundledSpriteAsset(ref);
      if(!bundled)await assertSourceUse(db,await assetRightsId(db,ref.assetId,ref.assetVersion),["display","customer-access"]);
      if(worn.has(key)){
        await resolveSpriteArtwork(db,p.owner,ref,"retained-equipment");
        sheet=await (bundled?readBundledSpriteImage(ref):readPixelArtworkObject(ref.assetId,ref.assetVersion));
      }else sheet=await readAppearanceImage(p.owner,{kind:"character",id:p.id},p.revision,ref);
      sheets.set(key,sheet);
    }
    parts.push({input:await sharp(sheet).extract({left:x,top:y,width:size,height:size}).png().toBuffer(),left:size*i,top:0});
  }
  const bytes=await sharp({create:{width:size*3,height:size,channels:4,background:"#00000000"}}).composite(parts).png().toBuffer();
  const fresh=await composition(p);
  const keys=(list:typeof layers)=>list.map(l=>spriteReferenceKey(l.ref)).join("/");
  ensure(keys(fresh.layers)===keys(layers));
  for(const {ref} of fresh.layers)if(!bundledSpriteAsset(ref))
    await assertSourceUse(db,await assetRightsId(db,ref.assetId,ref.assetVersion),["display","customer-access"]);
  return bytes;
}
