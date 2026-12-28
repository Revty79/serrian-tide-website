import {constructionArtworkPin,reviseConstructionArtwork} from "./artwork-construction-update";
import {strict as assert} from "node:assert";
import {test} from "node:test";
import {emptyMap,mapDocument,validTile} from "./map-document";
import {alignTacticalImage,calibration,convert,gridAddress,gridPoint,gridSegments,measure,snapPoint,standardGrid} from "./map-grid";
import {imageBudget,moveImage,newImagePlane,projectImages,setImages} from "./map-images";
import {portableConstruction,instantiateTemplate,constructionDefinition} from "./map-construction-library";
import {resizeMap} from "./map-operations";
import {buildContextArtwork,ownArtworkLicense} from "../worlds/artwork-intake";
import {artworkPackage} from "./artwork-package";

function source(){
 const {manifest,asset}=buildContextArtwork({assetId:crypto.randomUUID(),collectionId:crypto.randomUUID(),license:ownArtworkLicense("Artist",false),name:"Water",
  purpose:{kind:"map",category:"Sea",family:"local",use:"object"},source:{file:{path:"images/test.png",bytes:64,sha256:"a".repeat(64)},width:4096,height:2048,hasTransparency:true}});
 asset.mapImage=1;artworkPackage.parse(manifest);return asset;
}
test("a visual five-foot grid preserves tactical cells and has no cumulative drift",()=>{
 const doc=emptyMap(crypto.randomUUID(),"tactical",40,40);
 doc.grid={...standardGrid,spacing:5/3,visible:false,snap:true};
 assert.equal(gridPoint(doc.grid,15000,0).x,25000);
 assert.equal(measure({x:0,y:0},gridPoint(doc.grid,6,0),doc.calibration),30);
 assert.deepEqual(mapDocument.parse(doc).calibration,{unit:"ft",x:3,y:3});
 assert.throws(()=>mapDocument.parse({...doc,calibration:{unit:"ft",x:5,y:5}}));
});
test("150 mile subcell measurement and independent axes",()=>{
 const a={x:.125,y:.875},b={x:100.75,y:333.5};
 const scale=150/measure(a,b,null),c=calibration(scale,scale,"mi");
 assert.ok(Math.abs(measure(a,b,c,"mi")-150)<1e-10);
 assert.ok(Math.abs(measure(a,b,c,"km")-241.4016)<1e-10);
 assert.equal(convert(1,"yd","ft"),3);
 assert.equal(measure({x:0,y:0},{x:1,y:1},calibration(3,4,"m")),5);
});
test("both hex orientations round trip and choose the nearest axial center",()=>{
 for(const shape of ["pointy","flat"] as const){
  const g={...standardGrid,shape,spacing:5/3,x:-.25,y:17.1};
  for(const q of [-700,-1,0,15,17000])for(const r of [-300,0,4,1000]){
   const center=gridPoint(g,q,r);
   assert.deepEqual(gridAddress(g,center),{q,r});
   assert.deepEqual(snapPoint(g,{x:center.x+.1,y:center.y-.03}),center);
  }
 }
});
test("mixed layers keep independent transforms, clipping, source identity and private projections",async()=>{
 const doc=emptyMap(crypto.randomUUID()),asset=source(),p=newImagePlane(doc,asset,true);
 const mixed=mapDocument.parse(setImages(doc,[p],asset));
 assert.equal(p.y,16);assert.equal(p.height,32);
 assert.ok(!validTile(mixed,{artwork:asset.id,frame:0}));
 assert.throws(()=>moveImage(mixed,p.id,1));
 const used=new Set<string>();
 assert.deepEqual(projectImages({...mixed,images:[{...p,protected:true}]},used).images,[]);
 assert.equal(used.size,0);
 const resized=await resizeMap({document:mixed,bodies:{}},128,128,"center-center");
 assert.equal(resized.document.images?.[0].y,48);
 assert.equal(resized.document.images?.[0].width,64);
 assert.equal(setImages(mixed,[]).artwork.length,1);
 assert.throws(()=>mapDocument.parse({...mixed,images:[p,p]}));
});
test("working image memory is bounded for square and layered input",()=>{
 const cap=36*1024**2;
 for(const count of [1,2,4,8]){
  const sizes=imageBudget(Array.from({length:count},()=>({width:4096,height:4096,detail:4096})),cap);
  assert.ok(sizes.reduce((sum,p)=>sum+p.cost,0)<=cap);
 }
 assert.equal(imageBudget([{width:4096,height:2048,detail:4096}],cap)[0].width,4096);
 assert.equal(imageBudget([{width:22,height:11,detail:4096}],cap)[0].width,22);
});

test("tactical registration preserves its first point, rules scale and all other layers",()=>{
 const doc=emptyMap(crypto.randomUUID(),"tactical",40,40),asset=source();
 const image=newImagePlane(doc,asset,true),original=setImages(doc,[image],asset);
 const a={x:1.25,y:10},b={x:11.25,y:10};
 assert.throws(()=>alignTacticalImage(original,image.id,a,b,3,5));
 const draft=setImages(doc,[{...image,locked:false}],asset);
 const aligned=alignTacticalImage(draft,image.id,a,b,3,5);
 assert.equal(aligned.images[0].width,20);assert.equal(aligned.images[0].x,.625);
 assert.equal(aligned.grid.spacing,5/3);assert.equal(aligned.grid.x,1.25);
 assert.deepEqual(aligned.calibration,doc.calibration);assert.equal(aligned.layers,doc.layers);
 assert.equal(draft.images![0].width,40);
});

test("image templates omit protected sources and allocate fresh independent identities",()=>{
 const doc=emptyMap(crypto.randomUUID()),art=source(),privateArt=source();
 const p=newImagePlane(doc,art,true),q={...newImagePlane(doc,privateArt,false),protected:true};
 const draft=setImages(setImages(doc,[p],art),[p,q],privateArt);
 const transfer=portableConstruction(draft,{},"template");
 assert.equal(transfer.document.images?.length,1);
 assert.ok(!JSON.stringify(transfer).includes(privateArt.id));
 const def=constructionDefinition.parse({...transfer,kind:"template",id:crypto.randomUUID(),version:1,name:"Map",description:"",genres:[],creator:"Artist",source:"Owned",terms:"Owned",display:true,modify:true,recipients:false,export:true});
 const copy=instantiateTemplate(def,{instanceId:crypto.randomUUID(),kind:"template",definitionId:def.id,definitionVersion:1,collectionId:crypto.randomUUID(),collectionVersion:1});
 assert.notEqual(copy.document.images![0].id,p.id);
 copy.document.images![0].x=23;
 assert.equal(def.document.images![0].x,0);
});

test("editing an illustrated template preserves the image source dimensions and previous edition",()=>{
 const doc=emptyMap(crypto.randomUUID()),art=source();
 const plane=newImagePlane(doc,art,true);
 const transfer=portableConstruction(setImages(doc,[plane],art),{},"template");
 const def=constructionDefinition.parse({...transfer,kind:"template",id:crypto.randomUUID(),version:1,name:"Coast",description:"",genres:[],creator:"Artist",source:"Owned",terms:"Owned",display:true,modify:true,recipients:false,export:true});
 const base=artworkPackage.parse({format:"serrian-artwork-package",version:2,collection:{id:crypto.randomUUID(),version:1,name:"Coast",description:"",genres:[],tags:[]},constructions:[def],assets:[art],dependencies:[]});
 assert.deepEqual(constructionArtworkPin(art),def.document.artwork.find(a=>a.id===art.id));
 const previous=structuredClone(base);
 const draft={...base,collection:{...base.collection,version:2}};
 const revised=reviseConstructionArtwork(draft,base,{...art,name:"New image credit"});
 const edition=artworkPackage.parse(revised);
 assert.equal(edition.version,2);
 const pin=edition.constructions[0].document.artwork.find(a=>a.id===art.id)!;
 assert.equal(pin.version,2);
 assert.deepEqual(pin.image,{width:4096,height:2048});
 assert.deepEqual(edition.constructions[0].document.images,transfer.document.images);
 assert.deepEqual(previous,base);
});

test("both hex orientations clip partial sides to the visible map and export area",()=>{
 const area={x0:10,y0:5,x1:35,y1:41};
 for(const shape of ["pointy","flat"] as const){
  const g={...standardGrid,shape,spacing:5/3,x:.35,y:-.27};
  const edges=new Set<string>();
  let fullSides=0;
  gridSegments(g,area,16,(x,y,x2,y2)=>{
   for(const [u,v] of [[x,y],[x2,y2]]){
    assert.ok(u>=area.x0-1e-9&&u<=area.x1+1e-9&&v>=area.y0-1e-9&&v<=area.y1+1e-9);
    for(const [edge,bound] of Object.entries(area)){
     if(Math.abs((edge.startsWith("x")?u:v)-bound)<1e-9)edges.add(edge);
    }
   }
   if(Math.abs(Math.hypot(x-x2,y-y2)-g.spacing/Math.sqrt(3))<1e-9)fullSides++;
  });
  assert.equal(edges.size,4);assert.ok(fullSides>100);
  gridSegments(g,area,1,()=>assert.fail("Distant grid lines must stay suppressed"));
 }
});
