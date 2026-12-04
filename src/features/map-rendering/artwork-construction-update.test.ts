import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {artworkPackage,type ArtworkPackage} from "./artwork-package";
import {emptyMap} from "./map-document";
import {reviseConstructionArtwork} from "./artwork-construction-update";
test("new construction editions retain exact art until explicit edit, then advance affected pins once without mutating history",()=>{
 const imported=artworkPackage.parse(JSON.parse(readFileSync("public/atlas-v2/starter/v2/manifest.json","utf8"))),asset=imported.assets[1],document=emptyMap(randomUUID());document.artwork.push({id:asset.id,version:asset.version,framePixels:asset.slicing.framePixels,columns:asset.slicing.columns,rows:asset.slicing.rows});
 const definition={id:randomUUID(),version:1,kind:"template" as const,name:"Colony",description:"",genres:["science-fiction"],creator:"Owned fixture",source:"Original fixture",terms:"Fixture permission",display:true,modify:true,recipients:true,export:true,document,bodies:{}};
 const base:ArtworkPackage=artworkPackage.parse({...imported,version:2,constructions:[definition]}),snapshot=structuredClone(base),draft={...base,collection:{...base.collection,version:2}},changed=reviseConstructionArtwork(draft,base,{...asset,name:"Revised custom artwork"});assert.equal(changed.version,2);if(changed.version!==2)throw Error("Expected construction output");assert.equal(changed.assets[1].version,2);assert.equal(changed.assets[0].version,1);assert.equal(changed.constructions[0].version,2);assert.equal(changed.constructions[0].document.artwork[1].version,2);assert.deepEqual(base,snapshot);assert.deepEqual(document.artwork[1].version,1);assert.ok(artworkPackage.safeParse(changed).success);
 const editedAgain=reviseConstructionArtwork(changed,base,{...changed.assets[1],name:"Another input keystroke"});assert.equal(editedAgain.assets[1].version,2);if(editedAgain.version===2)assert.equal(editedAgain.constructions[0].version,2);assert.throws(()=>reviseConstructionArtwork(changed,base,{...asset,id:randomUUID()}),/outside the original/);
});
