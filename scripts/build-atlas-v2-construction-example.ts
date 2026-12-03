/** Deterministic, original instructional arrangements; no World or private data. */
import {writeFile} from "node:fs/promises";
import {emptyMap} from "../src/features/map-rendering/map-document";
import {artworkPackage} from "../src/features/map-rendering/artwork-package";
import {constructionDefinition} from "../src/features/map-rendering/map-construction-library";
import {writeArtworkZip} from "../src/features/worlds/artwork-zip";
async function main(){
const id=(n:number)=>`e53e0000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const base={version:1,description:"Original instructional starting arrangement; independently editable after placement.",genres:["general"],creator:"Serrian Tide project",source:"Original Atlas V2 instructional geometry using the built-in version-two starter artwork.",terms:"Original owner-requested Serrian Tide Atlas example arrangements. This is provenance intake; review intended display, modification, recipient and editable-export uses before official publication. No final commercial policy is established here.",display:true,modify:true,recipients:true,export:true,bodies:{}};
const planet=emptyMap(id(1),"world",32768,16384);planet.layers[0].background={artwork:"starter",frame:5};planet.wrapEastWest=true;planet.calibration={unit:"m",x:1220,y:1220};
const island=emptyMap(id(2),"regional",2048,1536);island.constructionVersion=2;island.layers[0].background={artwork:"starter",frame:4};island.geography=[{id:id(3),layer:id(2),kind:"terrain",name:"Editable island",classification:"Island",geographyId:null,visible:true,protected:false,minZoom:.00001,maxZoom:8,points:[{x:250,y:300},{x:1300,y:200},{x:1750,y:700},{x:1100,y:1300},{x:350,y:1100}],smooth:true,tile:{artwork:"starter",frame:0}}];
const village=emptyMap(id(4),"settlement",64,64);village.structuresVersion=1;village.settlementType="village";village.layers[0].background={artwork:"starter",frame:0};village.objects=[[16,16],[32,16],[16,32],[32,32]].map(([x,y],n)=>({id:id(10+n),layer:id(4),tile:{artwork:"starter",frame:32},x,y,width:4,height:4,anchorX:.5,anchorY:.5,turn:0,mirrorX:false,mirrorY:false,mechanics:{},placementVersion:2,structure:{name:`Cottage ${n+1}`,classification:"Building",protected:false,townId:null,placeId:null,shopId:null,geographyId:null,interior:null}}));
const kit=structuredClone(village);kit.family="local";delete kit.settlementType;kit.layers[0].background=null;
const definitions=[["Blank planetary map",planet,"template"],["Island region",island,"template"],["Small village",village,"template"],["Cottage block",kit,"kit"]] as const;
const manifest=artworkPackage.parse({format:"serrian-artwork-package",version:2,collection:{id:id(100),version:1,name:"Atlas construction examples",description:"Small original examples for explicit import and rights review; no permanent World library is installed.",genres:["general"],tags:["example","construction"]},assets:[],dependencies:[],constructions:definitions.map(([name,document,kind],n)=>constructionDefinition.parse({...base,id:id(110+n),kind,name,document}))});
await writeFile("public/atlas-v2/packages/construction-example-v2.zip",writeArtworkZip(new Map([["manifest.json",Buffer.from(JSON.stringify(manifest,null,2)+"\n")]])));
console.log("Built four deterministic original construction examples; no images or World data.");

}
main().catch(error=>{console.error(error);process.exitCode=1;});
