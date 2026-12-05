import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {emptyMap,mapDocument,mapReader} from "./map-document";
import {featurePointer,featureWithArtwork,finishFeature,featureAt,editFeature} from "./map-construction";
import {curveNetworkPath} from "./map-network";
import {draftTile,type MapDraft} from "./map-edit";
import {starterNetworkRoads as starterRoads} from "./starter-artwork";
import {bundledArtwork,bundledArtworkPin} from "./bundled-artwork";
import {routeSurfaceStrokes,stockRailSurface} from "./geographic-presentation";
function base(){const document=emptyMap(randomUUID(),"regional",8192,8192);document.constructionVersion=2;document.layers[0].background={artwork:"starter",frame:0};return{document,bodies:{}} satisfies MapDraft;}
function path(draft:MapDraft,points:{x:number;y:number}[],options:{width?:number;frame?:number;snap?:boolean;layer?:string}={}){let next=draft;for(const point of points)next=featurePointer(next,"construct-route",options.layer??next.document.layers[0].id,[point],{artwork:"starter",frame:options.frame??48},undefined,2,{routeWidth:options.width??1,snapRoutes:options.snap??true,transition:options.frame?undefined:starterRoads}).draft;return finishFeature(next);}
test("snapped branch inserts a shared junction and real artwork transitions cross chunk boundaries",()=>{
 const source=base(),main=path(source,[{x:20,y:31},{x:45,y:31}]),branch=path(main.draft,[{x:31,y:31.8},{x:31,y:50}]);const roads=branch.draft.document.geography!,mainPath=roads.find(f=>f.id===main.id)!;assert.equal(mainPath.kind,"route");if(mainPath.kind!=="route")throw Error();assert.deepEqual(mainPath.points[1],{x:31,y:31});
 assert.equal(draftTile(branch.draft,source.document.layers[0].id,31,31)?.frame,starterRoads.frames[14]);assert.equal(draftTile(branch.draft,source.document.layers[0].id,31,35)?.frame,starterRoads.frames[5]);assert.equal(draftTile(branch.draft,source.document.layers[0].id,35,35)?.frame,0);
 const moved=featurePointer(branch.draft,"move-junction",source.document.layers[0].id,[{x:31,y:31},{x:35,y:34}],{artwork:"starter",frame:48},main.id,2).draft;for(const feature of moved.document.geography!)if(feature.kind==="route")assert.ok(feature.points.some(p=>p.x===35&&p.y===34));assert.deepEqual(mainPath.points[1],{x:31,y:31});
 const curved=editFeature(branch.draft,main.id,f=>curveNetworkPath(branch.draft.document,f));const value=curved.document.geography!.find(f=>f.id===main.id)!;if(value.kind!=="route")throw Error();assert.deepEqual(value.points[0],mainPath.points[0]);assert.deepEqual(value.points.at(-1),mainPath.points.at(-1));assert.ok(value.points.some(p=>p.x===31&&p.y===31));mapDocument.parse(curved.document);
});
test("configurable water width, curved paths and independent crossing layers retain sparse editable geometry",()=>{
 const source=base(),river=path(source,[{x:2000,y:2000},{x:3000,y:3000},{x:4000,y:2300}],{width:20,frame:4,snap:false}),layer=source.document.layers[0].id;
 assert.equal(Object.keys(river.draft.document.chunks).length,0);assert.equal(draftTile(river.draft,layer,2500,2500)?.frame,4);assert.equal(draftTile(river.draft,layer,2520,2500)?.frame,0);
 const curved=editFeature(river.draft,river.id,f=>curveNetworkPath(river.draft.document,f));assert.equal(Object.keys(curved.document.chunks).length,0);assert.notDeepEqual(curved.document.geography,river.draft.document.geography);
 const crossings={...river.draft,document:{...river.draft.document,layers:[...river.draft.document.layers,{id:randomUUID(),name:"Bridges",visible:true,locked:false,opacity:1}]}};const branch=path(crossings,[{x:3000,y:3000},{x:3000,y:3500}],{width:2,frame:1,layer:crossings.document.layers[1].id});assert.equal(branch.draft.document.geography?.length,2);assert.notEqual(branch.draft.document.geography![0].layer,branch.draft.document.geography![1].layer);
});
test("wrapped path picking and junction movement use the same seam as visible geometry",()=>{
 const draft=base();draft.document.family="world";draft.document.wrapEastWest=true;const route=path(draft,[{x:8180,y:40},{x:10,y:40},{x:20,y:50}]);assert.equal(featureAt(route.draft,draft.document.layers[0].id,{x:2,y:40},2)?.id,route.id);
 const moved=featurePointer(route.draft,"move-junction",draft.document.layers[0].id,[{x:10,y:40},{x:12,y:45}],{artwork:"starter",frame:48},route.id,2).draft;const feature=moved.document.geography![0];if(feature.kind!=="route")throw Error();assert.ok(feature.points.some(p=>p.x===8204&&p.y===45));
});
test("axis-aligned path widths remain exact at chunk edges and locked junction edits refuse",()=>{
 const source=base(),road=path(source,[{x:10,y:31},{x:60,y:31}],{width:20,frame:1,snap:false}),layer=source.document.layers[0].id;
 const rows=Array.from({length:50},(_,y)=>y).filter(y=>draftTile(road.draft,layer,32,y)?.frame===1);assert.equal(rows.length,20);assert.ok(rows.includes(31));
 const locked=structuredClone(road.draft);locked.document.layers[0].locked=true;assert.throws(()=>featurePointer(locked,"move-junction",layer,[{x:10,y:31},{x:12,y:32}],{artwork:"starter",frame:1},road.id,2),/Unlock/);assert.deepEqual(locked.document.geography,road.draft.document.geography);
});
test("wide starter paths use dirt from one edge to the other over any background",()=>{
 const source=base(),layer=source.document.layers[0].id;
 source.document.layers[0].background={artwork:"starter",frame:11};
 const road=path(source,[{x:10,y:31},{x:60,y:31}],{width:8});
 assert.equal(draftTile(road.draft,layer,32,31)?.frame,starterRoads.interiorFrame);
 assert.equal(draftTile(road.draft,layer,32,28)?.frame,starterRoads.interiorFrame);
 const street=path(source,[{x:10,y:31},{x:60,y:31}],{width:2});
 assert.deepEqual([30,31,32,33].map(y=>draftTile(street.draft,layer,32,y)?.frame),[11,1,1,11]);
 const savedStreet=street.draft.document.geography?.[0];
 assert.ok(savedStreet?.kind==="route");
 assert.equal(savedStreet.tile.frame,48);
 const gravel=editFeature(street.draft,street.id,feature=>feature.kind==="route"?{...feature,transition:{...feature.transition!,interiorFrame:8}}:feature);
 const sameStyle=editFeature(gravel,street.id,feature=>featureWithArtwork(feature,{artwork:"starter",frame:49},starterRoads));
 assert.deepEqual([30,31,32,33].map(y=>draftTile(sameStyle,layer,32,y)?.frame),[11,8,8,11]);
 const invalid=structuredClone(road.draft.document),feature=invalid.geography![0];if(feature.kind!=="route")throw Error();feature.transition!.interiorFrame=4095;assert.throws(()=>mapDocument.parse(invalid),/pinned artwork frame/);
});

test("stock railway stays visible at overview scale and uses exact straight track up close",()=>{
 const pack=bundledArtwork.find(entry=>entry.slug==="rail-track");
 assert.ok(pack);
 const pin=bundledArtworkPin(pack),layer=randomUUID(),document=emptyMap(layer,"local");
 document.artwork.push(pin);
 document.layers[0].background={artwork:"starter",frame:0};
 const transition=pack.asset.autotiles[0];
 const rail={artwork:pin.id,frame:0};
 const draw=(draft:MapDraft,points:{x:number;y:number}[])=>finishFeature(points.reduce((stage,point)=>
  featurePointer(stage,"construct-route",layer,[point],rail,undefined,.5,{routeWidth:1,transition}).draft,draft)).draft;
 const trunk=draw({document,bodies:{}},[{x:4,y:20},{x:34,y:20}]);
 const mixed=draw(trunk,[{x:14,y:10},{x:28,y:17}]);
 const reader=mapReader(mixed.document,mixed.bodies,"track",()=>"");
 const surface=stockRailSurface(rail,pin.version);
 assert.ok(surface);
 const [bed,rails,gap]=routeSurfaceStrokes(1,2,surface);
 assert.ok(bed.width>rails.width&&rails.width>gap.width&&rails.width*2>=2.4);
 assert.notEqual(rails.color,bed.color);
 assert.equal(stockRailSurface(rail,pin.version+1),undefined);
 assert.equal(reader.planOverview,false);
 assert.equal(reader.networkOverview,true);
 const cells=[...reader.planConnectedCells!(layer,{x0:0,y0:0,x1:64,y1:64},true)];
 assert.deepEqual(cells.find(cell=>cell.x===32&&cell.y===20)?.tile,{artwork:pin.id,frame:10,turn:0});
 assert.equal(cells.some(cell=>cell.y<20),false);
});
