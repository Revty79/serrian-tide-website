import "server-only";
import type {MapDocument} from "@/features/map-rendering/map-document";
import {geographicPrivatePlaces} from "./geographic-privacy";
import type {WorldTransaction} from "./world-access-service";

export async function hiddenMapPlaces(tx:Pick<WorldTransaction,"execute">,worldId:string){return new Set((await tx.execute<{id:string}>(geographicPrivatePlaces(worldId))).rows.map(r=>r.id));}
/** Explicit public labels are authored map text. A private lore association
 * never supplies its name or identifier to the ordinary map projection. */
export function ordinaryMapGeography(document:MapDocument,hidden:ReadonlySet<string>):MapDocument{
 if(!document.geography)return document;
 const visible=new Set(document.layers.filter(l=>l.visible).map(l=>l.id));
 return{...document,geography:document.geography.filter(f=>f.visible&&!f.protected&&visible.has(f.layer)).map(f=>({...f,geographyId:f.geographyId&&hidden.has(f.geographyId)?null:f.geographyId}))};
}
export const mapHasBase=(document:MapDocument,layer:string)=>!!document.layers.find(l=>l.id===layer)?.background||!!document.geography?.some(f=>f.layer===layer&&f.visible&&(f.kind==="terrain"||f.kind==="route"));
