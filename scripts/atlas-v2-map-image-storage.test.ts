import {strict as assert} from "node:assert";
import {test} from "node:test";
import sharp from "sharp";
import {createHash} from "node:crypto";
import {buildContextArtwork,ownArtworkLicense} from "../src/features/worlds/artwork-intake";

import {artworkPackage} from "../src/features/map-rendering/artwork-package";

// The storage adapter imports the application DB module. This decoder
// exercise needs no connection and cannot use a configured owner target.
process.env.DATABASE_URL="postgresql://127.0.0.1:1/no_database";
async function preparePixelImage(...args:Parameters<typeof import("../src/features/worlds/artwork-storage").preparePixelImage>){
 return (await import("../src/features/worlds/artwork-storage")).preparePixelImage(...args);
}
function upload(bytes:Buffer,width:number,height:number,extension:string){
 const {manifest,asset}=buildContextArtwork({assetId:crypto.randomUUID(),collectionId:crypto.randomUUID(),license:ownArtworkLicense("Owned fixture",false),name:"Oriented image",
  purpose:{kind:"map",category:"Map images",family:"local",use:"object"},source:{file:{path:"images/test."+extension,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")},width,height,hasTransparency:true}});
 asset.mapImage=1;
 return {manifest,asset};
}

test("rotate a JPEG once while keeping the exact private original",async()=>{
 const bytes=await sharp({create:{width:800,height:400,channels:3,background:"#446688"}}).withMetadata({orientation:6}).jpeg().toBuffer();
 const {asset,manifest}=upload(bytes,400,800,"jpg");artworkPackage.parse(manifest);
 const {objects}=await preparePixelImage(asset,bytes);
 assert.deepEqual(objects[0].data,bytes);
 const meta=await sharp(objects[1].data).metadata();
 assert.equal(meta.width,384);assert.equal(meta.height,768);assert.equal(meta.orientation,undefined);
 await assert.rejects(preparePixelImage({...asset,mapImage:undefined},bytes),/upright/);
});
test("retain alpha and source size on small unsliced PNG and WebP previews",async()=>{
 for(const kind of ["png","webp"] as const){
  const bytes=await sharp({create:{width:71,height:39,channels:4,background:"#44aabb80"}})[kind]().toBuffer();
  const {asset}=upload(bytes,71,39,kind);
  const {objects}=await preparePixelImage(asset,bytes);
  const {info,data}=await sharp(objects[1].data).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,71);assert.equal(info.height,39);assert.equal(info.channels,4);assert.equal(data[3],128);
 }
});
test("refuse forged dimensions, type confusion, oversized and damaged originals",async()=>{
 const raw=await sharp({create:{width:60,height:40,channels:4,background:"#3366ab40"}}).png().toBuffer();
 const {asset,manifest}=upload(raw,60,40,"png");
 await assert.rejects(preparePixelImage({...asset,width:59},raw));
 asset.slicing.width=30;assert.throws(()=>artworkPackage.parse(manifest));asset.slicing.width=60;
 asset.illustration="item";assert.throws(()=>artworkPackage.parse(manifest));
 const large=await sharp({create:{width:8193,height:2,channels:3,background:"#ffffff"}}).png().toBuffer();
 await assert.rejects(preparePixelImage(upload(large,8193,2,"png").asset,large));
 const truncated=raw.subarray(0,raw.length/2);
 await assert.rejects(preparePixelImage(upload(truncated,60,40,"png").asset,truncated));
});
