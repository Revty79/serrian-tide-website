import "server-only";
import type {MapDocument,MapObject} from "@/features/map-rendering/map-document";
import {geographicPrivatePlaces} from "./geographic-privacy";
import type {WorldTransaction} from "./world-access-service";

export async function hiddenMapPlaces(tx:Pick<WorldTransaction,"execute">,worldId:string){return new Set((await tx.execute<{id:string}>(geographicPrivatePlaces(worldId))).rows.map(r=>r.id));}
export function withoutFloorPlanNotes(document:MapDocument){
 if(!document.geography?.some(feature=>feature.floorPlan?.refereeNotes!==undefined))return document;
 return{...document,geography:document.geography.map(feature=>{
  if(feature.floorPlan?.refereeNotes===undefined)return feature;
  const floorPlan={...feature.floorPlan};delete floorPlan.refereeNotes;
  return{...feature,floorPlan};
 })};
}
/** Explicit public labels are authored map text. A private lore association
 * never supplies its name or identifier to the ordinary map projection. */
export function ordinaryMapGeography(document:MapDocument,hidden:ReadonlySet<string>,forExport=false):MapDocument{
 if(document.constructionSources||document.protectedAreas){document={...document};delete document.constructionSources;delete document.protectedAreas;}
 if(!document.geography)return document;
 const visible=new Set(document.layers.filter(l=>l.visible).map(l=>l.id));
 return withoutFloorPlanNotes({...document,geography:document.geography.filter(f=>f.visible&&!f.protected&&visible.has(f.layer)&&(!forExport||!f.geographyId||!hidden.has(f.geographyId))).map(f=>{
  const feature={...f,geographyId:f.geographyId&&hidden.has(f.geographyId)?null:f.geographyId};
  delete feature.mechanics;
  return feature;
 })});
}
export function ordinaryExportObject(object:MapObject,hidden:ReadonlySet<string>) {
 const structure=object.structure;
 return !structure||!structure.protected&&![structure.geographyId,structure.townId,structure.placeId,structure.shopId].some(id=>id&&hidden.has(id));
}
export const mapHasBase=(document:MapDocument,layer:string)=>!!document.layers.find(l=>l.id===layer)?.background||!!document.geography?.some(f=>f.layer===layer&&f.visible&&(f.kind==="terrain"||f.kind==="route"));
export function ordinaryMapObject(object:MapObject,hidden:ReadonlySet<string>):MapObject{
 const safe={...object,mechanics:{}};
 if(!object.structure)return safe;
 if(object.structure.protected){delete safe.structure;return safe;}
 const structure={...object.structure};for(const field of ["townId","placeId","shopId","geographyId"]as const)if(structure[field]&&hidden.has(structure[field]))structure[field]=null;
 return{...safe,structure};
}
