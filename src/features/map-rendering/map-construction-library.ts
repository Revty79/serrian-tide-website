import {projectImages,setImages} from "./map-images";
import {z} from "zod";
import {mapDocument,mapChunk,type MapDocument,type MapChunk} from "./map-document";
import type {MapPoint} from "./model";
import type {MapDraft} from "./map-edit";
import {duplicateStructure,structureBounds,structurePlacement} from "./map-structures";
import {featureBounds} from "./map-geography";
import {isCelestialFamily} from "./map-family";
import type {ConstructionPin} from "./map-connections";
export {constructionPin,type ConstructionPin} from "./map-connections";
export const constructionDefinition=z.object({id:z.uuid(),version:z.number().int().min(1).max(1000000),kind:z.enum(["kit","template"]),name:z.string().trim().min(1).max(160),description:z.string().max(2000),genres:z.array(z.string().trim().min(1).max(80)).max(32),creator:z.string().trim().min(1).max(160),source:z.string().trim().min(1).max(2000),terms:z.string().trim().min(1).max(4000),display:z.boolean(),modify:z.boolean(),recipients:z.boolean(),export:z.boolean(),document:mapDocument,bodies:z.record(z.string().regex(/^[a-f0-9]{64}$/),mapChunk)}).strict().superRefine((d,c)=>{
 const issue=(message:string)=>c.addIssue({code:"custom",message});
 if(d.document.parent||d.document.level||d.document.protectedAreas?.length||d.document.constructionSources?.length||d.document.geography?.some(f=>f.geographyId||f.protected||!f.visible||f.floorPlan?.refereeNotes!==undefined||f.mechanics!==undefined)||d.document.objects.some(o=>Object.keys(o.mechanics).length||o.structure&&(o.structure.geographyId||o.structure.townId||o.structure.placeId||o.structure.shopId||o.structure.protected))||Object.values(d.bodies).some(b=>Object.keys(b.mechanics).length))issue("Portable constructions contain artwork and public names, without World associations, private details, mechanics or other library pins.");
 if(d.document.layers.some(l=>!l.visible)||Object.keys(d.document.chunks).length>128||d.document.objects.length>512||(d.document.geography?.length??0)>128)issue("A construction definition is limited to 128 chunks, 512 objects, 128 features and visible layers.");
 const wanted=new Set(Object.values(d.document.chunks));if(wanted.size!==Object.keys(d.bodies).length||[...wanted].some(h=>!d.bodies[h]))issue("Include exactly the construction's immutable chunk bodies.");
 if(d.kind==="kit"&&(Object.keys(d.document.chunks).length||d.document.layers.some(l=>l.background)))issue("Kits contain reusable object and geographic arrangements. Use a template for repeated backgrounds and painted chunks.");
 if(d.kind==="kit"&&!d.document.objects.length&&!d.document.geography?.length)issue("Add objects or geographic artwork before making a kit.");
 if(d.document.images?.some(p=>p.protected||!p.visible||d.kind==="kit"))issue("Use only visible public image layers in a map template.");
 if(d.kind==="kit"&&(d.document.width>1024||d.document.height>1024))issue("A reusable kit must fit a 1024-by-1024-cell arrangement. Use a template for a larger map.");
});
export type ConstructionDefinition=z.infer<typeof constructionDefinition>;
function fitKit(document: MapDocument) {
 const bounds = [...document.objects.map(structureBounds), ...document.geography?.map(featureBounds) ?? []];
 if (!bounds.length) throw Error("Add objects or geographic artwork before exporting a kit.");
 const x = Math.floor(Math.min(...bounds.map(b => b.x0))), y = Math.floor(Math.min(...bounds.map(b => b.y0)));
 const width = Math.ceil(Math.max(...bounds.map(b => b.x1))) - x + 1;
 const height = Math.ceil(Math.max(...bounds.map(b => b.y1))) - y + 1;
 const offset = (point: MapPoint) => ({ x: point.x - x, y: point.y - y });
 document.width = width;
 document.height = height;
 document.objects = document.objects.map(object => ({ ...object, ...offset(object) }));
 if (document.geography) document.geography = document.geography.map(feature => ({
  ...feature, ...("points" in feature ? { points: feature.points.map(offset) } : { point: offset(feature.point) }),
 }));
}

/** Explicit export removes scoped metadata; it never mutates the author draft. */
export function portableConstruction(document:MapDocument,bodies:Record<string,MapChunk>,kind:"kit"|"template"){
 const result=structuredClone(document);delete result.parent;delete result.level;delete result.constructionSources;delete result.protectedAreas;
 if(result.images)Object.assign(result,setImages(result,kind==="kit"?[]:projectImages(result,new Set()).images??[]));
 const layers=new Set(result.layers.filter(l=>l.visible).map(l=>l.id));result.layers=result.layers.filter(l=>layers.has(l.id)).map(l=>({...l,locked:false,...(kind==="kit"?{background:null}:{})}));if(!result.layers.length)throw Error("Show a layer before exporting construction artwork.");
 result.objects=result.objects.filter(o=>layers.has(o.layer)&&!o.structure?.protected).map(o=>{const n=duplicateStructure(o);if(n.structure)n.structure.name=o.structure!.name;n.mechanics={};return n;});
 if(result.geography)result.geography=result.geography.filter(f=>layers.has(f.layer)&&f.visible&&!f.protected).map(f=>{
  const feature={...f,geographyId:null};
  if(feature.floorPlan)delete feature.floorPlan.refereeNotes;
  delete feature.mechanics;
  return feature;
 });
 result.chunks=kind==="kit"?{}:Object.fromEntries(Object.entries(result.chunks).filter(([key])=>layers.has(key.split(":")[0])));
 if(kind==="kit"){
  fitKit(result);
  if(isCelestialFamily(result.family))result.calibration=null;
  result.family="local";delete result.displayUnit;delete result.grid;delete result.paper;delete result.scaleBar;delete result.settlementType;delete result.wrapEastWest;
 }
 const selected:Record<string,MapChunk>={};for(const hash of new Set(Object.values(result.chunks))){const body=bodies[hash];if(!body)throw Error("Load the template's bounded painted areas before exporting.");if(Object.keys(body.mechanics).length)throw Error("Remove mechanical metadata from a separate map copy before exporting a template.");selected[hash]=body;}
 return{document:mapDocument.parse(result),bodies:selected};
}
export const constructionTransfer=z.object({format:z.literal("serrian-construction-transfer"),version:z.literal(1),kind:z.enum(["kit","template"]),name:z.string().trim().min(1).max(160),document:mapDocument,bodies:z.record(z.string().regex(/^[a-f0-9]{64}$/),mapChunk)}).strict().superRefine((v,c)=>{const raw={...v} as Record<string,unknown>;delete raw.format;const checked=constructionDefinition.safeParse({...raw,id:"00000000-0000-4000-8000-000000000000",description:"",genres:[],creator:"Review in manager",source:"Atlas arrangement",terms:"Pending explicit review",display:false,modify:false,recipients:false,export:false});if(!checked.success)c.addIssue({code:"custom",message:checked.error.issues.map(i=>i.message).join(" ")});});
export function instantiateTemplate(definition:ConstructionDefinition,pin:ConstructionPin):MapDraft{
 const document=structuredClone(definition.document),ids=new Map(document.layers.map(l=>[l.id,crypto.randomUUID()]));if(document.images)document.images=document.images.map(p=>({...p,id:crypto.randomUUID()}));document.layers=document.layers.map(l=>({...l,id:ids.get(l.id)!}));document.objects=document.objects.map(o=>({...duplicateStructure(o),...(o.structure?{structure:{...duplicateStructure(o).structure!,name:o.structure.name}}:{}),layer:ids.get(o.layer)!}));if(document.geography)document.geography=document.geography.map(f=>({...f,id:crypto.randomUUID(),layer:ids.get(f.layer)!}));document.chunks=Object.fromEntries(Object.entries(document.chunks).map(([key,h])=>{const[layer,x,y]=key.split(":");return[`${ids.get(layer)}:${x}:${y}`,h];}));document.constructionSources=[pin];return{document:mapDocument.parse(document),bodies:structuredClone(definition.bodies)};
}
export function rotateConstructionKit(definition: ConstructionDefinition): ConstructionDefinition {
 if(definition.kind!=="kit")throw Error("Rotate object arrangements with the kit placement controls.");
 const doc=definition.document;
 const rotate=(point:MapPoint)=>({x:-point.y,y:point.x});
 const document: MapDocument = {
  ...doc,
  objects:doc.objects.map(object=>({...object,...rotate(object),turn:(object.turn+1)%4})),
  ...(doc.geography?{geography:doc.geography.map(feature=>({
   ...feature,...("points"in feature?{points:feature.points.map(rotate)}:{point:rotate(feature.point)}),
  }))}:{}),
 };
 fitKit(document);
 return {...definition,document:mapDocument.parse(document)};
}
export function placeConstructionKit(draft:MapDraft,definition:ConstructionDefinition,pin:ConstructionPin,layer:string,point:MapPoint){
 if(definition.kind!=="kit"||draft.document.layers.find(l=>l.id===layer)?.locked)throw Error("Choose an unlocked layer and a construction kit.");
 const document=structuredClone(draft.document),artwork=[...document.artwork];for(const art of definition.document.artwork){const existing=artwork.find(a=>a.id===art.id);if(existing&&(existing.version!==art.version||existing.framePixels!==art.framePixels||existing.columns!==art.columns||existing.rows!==art.rows))throw Error("This kit needs another version of an artwork already pinned here. Keep exact versions or use a separate map.");if(!existing)artwork.push(art);}
 const objects=definition.document.objects.map(o=>({...duplicateStructure(o),...(o.structure?{structure:{...duplicateStructure(o).structure!,name:o.structure.name}}:{}),layer,x:o.x+point.x,y:o.y+point.y})),features=definition.document.geography?.map(f=>({...f,id:crypto.randomUUID(),layer,...("points"in f?{points:f.points.map(p=>({x:p.x+point.x,y:p.y+point.y}))}:{point:{x:f.point.x+point.x,y:f.point.y+point.y}})}))??[];
 if(objects.some(o=>structurePlacement(document,o).outside))throw Error("The complete kit must fit inside this map. Choose a point farther inward.");
 document.objects.push(...objects);if(features.length)document.geography=[...document.geography??[],...features];document.artwork=artwork;if(features.length)document.constructionVersion=2;if(objects.some(o=>o.structure||o.placementVersion))document.structuresVersion=1;document.constructionSources=[...document.constructionSources??[],pin];
 const overlaps=objects.reduce((n,o)=>n+structurePlacement(draft.document,o).overlaps.length,0);
 return{draft:{...draft,document:mapDocument.parse(document)},overlaps};
}
