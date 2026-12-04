import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {emptyMap,mapDocument,type MapObject} from "./map-document";
import {anchorBounds} from "./map-connections";
import {constructionDefinition,constructionTransfer,instantiateTemplate,placeConstructionKit,portableConstruction,rotateConstructionKit,type ConstructionPin} from "./map-construction-library";
const layer=randomUUID();
const object=(x:number,privateDetails=false):MapObject=>({id:randomUUID(),layer,tile:{artwork:"starter",frame:32},x,y:30,width:4,height:4,anchorX:.5,anchorY:.5,turn:1,mirrorX:false,mirrorY:false,mechanics:{notes:"PRIVATE mechanical notes"},placementVersion:2,structure:{name:privateDetails?"PRIVATE structure":"Depot",classification:"Building",protected:privateDetails,townId:randomUUID(),placeId:randomUUID(),shopId:randomUUID(),geographyId:randomUUID(),interior:{id:randomUUID(),name:"Planned depot"}}});
function fixture(){const document=mapDocument.parse({...emptyMap(layer,"settlement",128,128),structuresVersion:1,settlementType:"modern district",objects:[object(30),object(60,true)]});return document;}
function definition(){return constructionDefinition.parse({id:randomUUID(),version:1,kind:"kit",name:"Depot kit",description:"",genres:["modern"],creator:"Owned fixture",source:"Original arrangement",terms:"Fixture permission",display:true,modify:true,recipients:true,export:true,...portableConstruction(fixture(),{},"kit")});}
const pin=(id:string,kind:"kit"|"template"="kit"):ConstructionPin=>({instanceId:randomUUID(),collectionId:randomUUID(),collectionVersion:1,definitionId:id,definitionVersion:1,kind});
test("explicit portable export strips World associations/private objects/mechanics and keeps original draft exact",()=>{const original=fixture(),copy=structuredClone(original),portable=portableConstruction(original,{},"kit");assert.deepEqual(original,copy);assert.equal(portable.document.objects.length,1);assert.equal(portable.document.objects[0].structure!.townId,null);assert.deepEqual(portable.document.objects[0].mechanics,{});assert.equal(JSON.stringify(portable).includes("PRIVATE"),false);assert.equal(portable.document.width,5);assert.notEqual(portable.document.objects[0].structure!.interior!.id,copy.objects[0].structure!.interior!.id);assert.ok(constructionTransfer.safeParse({format:"serrian-construction-transfer",version:1,kind:"kit",name:"Depot",...portable}).success);});
test("kit placements and templates have independent identities with exact artwork versions and calibration",()=>{const d=definition(),original=structuredClone(d),base=emptyMap(randomUUID(),"regional",8192,8192);base.calibration={unit:"m",x:17,y:11};const a=placeConstructionKit({document:base,bodies:{}},d,pin(d.id),base.layers[0].id,{x:100,y:200}),b=placeConstructionKit(a.draft,d,pin(d.id),base.layers[0].id,{x:200,y:200});assert.deepEqual(b.draft.document.calibration,base.calibration);assert.notEqual(b.draft.document.objects[0].id,b.draft.document.objects[1].id);assert.equal(b.draft.document.objects[0].structure!.name,"Depot");assert.deepEqual(b.draft.document.artwork,base.artwork);const t={...d,kind:"template" as const},one=instantiateTemplate(t,pin(t.id,"template")),two=instantiateTemplate(t,pin(t.id,"template"));assert.notEqual(one.document.layers[0].id,two.document.layers[0].id);assert.notEqual(one.document.objects[0].id,two.document.objects[0].id);assert.equal(one.document.constructionSources![0].definitionVersion,1);assert.deepEqual(d,original);});
test("a database JSON object's key order does not change a pinned artwork identity",()=>{const d=definition(),a=d.document.artwork[0];d.document.artwork[0]={rows:a.rows,columns:a.columns,framePixels:a.framePixels,version:a.version,id:a.id};const base=emptyMap(randomUUID(),"local",64,64);assert.equal(placeConstructionKit({document:base,bodies:{}},d,pin(d.id),base.layers[0].id,{x:10,y:10}).draft.document.artwork.length,1);});
test("atomic placement refuses unavailable pinned versions, off-map footprints and private portable metadata",()=>{const d=definition(),base=emptyMap(randomUUID(),"local",16,16),snapshot=structuredClone(base);assert.throws(()=>placeConstructionKit({document:base,bodies:{}},d,pin(d.id),base.layers[0].id,{x:15,y:15}),/fit inside/);assert.deepEqual(base,snapshot);assert.equal(constructionDefinition.safeParse({...d,document:fixture()}).success,false);const different=structuredClone(d);different.document.artwork[0].version=1;different.document.artwork[0].columns=4;different.document.artwork[0].rows=4;assert.throws(()=>placeConstructionKit({document:base,bodies:{}},different,pin(d.id),base.layers[0].id,{x:1,y:1}),/another version/);});
test("parent anchors use full rotated bounds and ordinary filtering independently of map calibration",()=>{const d=fixture(),o=d.objects[0],bounds=anchorBounds(d,{kind:"object",id:o.id});assert.deepEqual(bounds,{x0:28,y0:28,x1:32,y1:32});assert.equal(anchorBounds(d,{kind:"area",x:120,y:120,width:20,height:10}),null);assert.equal(anchorBounds({...d,layers:d.layers.map(l=>({...l,visible:false}))},{kind:"object",id:o.id},true),null);assert.equal(anchorBounds(d,{kind:"object",id:randomUUID()}),null);});

test("a kit rotates boundary anchors and restores its exact arrangement after four turns",()=>{
 const original=fixture();
 original.objects=[{...original.objects[0],turn:0,width:3,height:5,anchorX:0,anchorY:0}];
 original.family="galaxy";
 delete original.settlementType;
 original.calibration={unit:"ly",x:1,y:1};
 const kit={...definition(),...portableConstruction(original,{},"kit")};
 assert.equal(kit.document.calibration,null);
 assert.equal(kit.document.objects[0].y,0);
 const rotated=rotateConstructionKit(kit);
 assert.deepEqual([rotated.document.width,rotated.document.height],[6,4]);
 assert.deepEqual([rotated.document.objects[0].x,rotated.document.objects[0].y,rotated.document.objects[0].turn],[5,0,1]);
 const complete=[0,1,2].reduce(current=>rotateConstructionKit(current),rotated);
 assert.deepEqual(complete.document,kit.document);
});
