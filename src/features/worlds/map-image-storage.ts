import "server-only";
import type {PackageAsset} from "@/features/map-rendering/artwork-package";
import {and,eq} from "drizzle-orm";
import sharp from "sharp";
import {db} from "@/db";
import {atlasAssetVersion} from "@/db/world-asset-schema";
import {atlasPixelArtwork} from "@/db/world-pixel-map-schema";
import {imageEdges,scaledImage} from "@/features/map-rendering/map-images";
import {persistentArtworkStorage} from "./artwork-storage";
import {WorldError} from "./world-errors";

// Authorization belongs to the map or export caller. This cache holds encoded
// working bytes only and never stores permissions, manifests or source bytes.
const cache=new Map<string,Buffer>();
const limit=24*1024*1024;
let total=0, active=0;
export async function workingMapImage(id:string,version:number,edge:number,nearest=false) {
 if(!imageEdges.some(n=>n===edge))throw new WorldError("Choose a supported map image size.",400);
 const [row]=await db.select({objects:atlasAssetVersion.objects,asset:atlasPixelArtwork.manifest})
  .from(atlasPixelArtwork).innerJoin(atlasAssetVersion,and(eq(atlasAssetVersion.assetId,atlasPixelArtwork.assetId),eq(atlasAssetVersion.version,atlasPixelArtwork.version)))
  .where(and(eq(atlasPixelArtwork.assetId,id),eq(atlasPixelArtwork.version,version)));
 const original=row?.objects.find(o=>o.type==="original");
 const asset=row?.asset as PackageAsset|undefined;
 if(!original||!asset?.mapImage)throw new WorldError("This map image is unavailable.",404);
 const key=[asset.file.sha256,edge,nearest].join("/");
 const hit=cache.get(key);
 if(hit){cache.delete(key);cache.set(key,hit);return hit;}
 if(active>=3)throw new WorldError("Map images are busy. Retry in a moment.",429);
 active++;
 try{
  const raw=await persistentArtworkStorage.read(original);
  const {width,height}=scaledImage(asset,edge);
  const png=await sharp(raw,{limitInputPixels:16777216,failOn:"warning"}).rotate()
   .resize(width,height,{fit:"fill",kernel:nearest?"nearest":"lanczos3"}).toColourspace("srgb").png({compressionLevel:3}).toBuffer();
  if(png.length<=limit&&!cache.has(key)){
   for(const [old,bytes] of cache){
    if(total+png.length<=limit)break;
    total-=bytes.length;cache.delete(old);
   }
   cache.set(key,png);total+=png.length;
  }
  return png;
 }finally{active--;}
}
