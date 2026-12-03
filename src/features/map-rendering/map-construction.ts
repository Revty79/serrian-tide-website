import {mapDocument,type MapTileValue} from "./map-document";
import {featurePoints,terrainOutline,moveGeographicFeature,polygonContains,segmentDistance,type MapGeographicFeature} from "./map-geography";
import type {MapDraft} from "./map-edit";
import type {MapPoint} from "./model";

export type ConstructionTool="construct-terrain"|"construct-boundary"|"construct-label"|"construct-marker"|"select-feature"|"move-feature"|"move-vertex";
export const constructionTools:readonly ConstructionTool[]=["construct-terrain","construct-boundary","construct-label","construct-marker","select-feature","move-feature","move-vertex"];
export function editFeature(draft:MapDraft,id:string,update:(feature:MapGeographicFeature)=>MapGeographicFeature|null):MapDraft{
 const feature=draft.document.geography?.find(f=>f.id===id);if(!feature||draft.document.layers.find(l=>l.id===feature.layer)?.locked)throw Error("Choose a geographic feature on an unlocked layer.");
 const changed=update(structuredClone(feature));return{...draft,document:mapDocument.parse({...draft.document,geography:draft.document.geography!.flatMap(f=>f.id===id?changed?[changed]:[]:[f])})};
}
export function featureAt(draft:MapDraft,layer:string,point:MapPoint,tolerance:number){
 return[...(draft.document.geography??[])].reverse().find(f=>{if(!f.visible||f.layer!==layer)return false;const points=featurePoints(f);return f.kind==="terrain"&&polygonContains(terrainOutline(f),point.x,point.y)||points.some(p=>Math.hypot(p.x-point.x,p.y-point.y)<=tolerance)||points.slice(1).some((p,n)=>segmentDistance(point,points[n],p)<=tolerance);});
}
export function featurePointer(draft:MapDraft,tool:ConstructionTool,layer:string,points:readonly MapPoint[],tile:MapTileValue,selected:string|undefined,tolerance:number):{draft:MapDraft;selected?:string}{
 if(draft.document.layers.find(l=>l.id===layer)?.locked)throw Error("Unlock the layer before constructing geography.");
 const point=points.at(-1)!;if(point.y<0||point.y>draft.document.height||point.x<0||point.x>draft.document.width)return{draft,selected};
 if(tool.startsWith("construct-")){
  const kind=tool.slice(10) as "terrain"|"boundary"|"label"|"marker";
  if(draft.sketch&&(draft.sketch.kind!==kind||draft.sketch.layer!==layer))throw Error("Finish or cancel the retained outline before starting another kind or layer.");
  const next=[...(draft.sketch?.points??[])],previous=next.at(-1);let x=point.x;
  if(previous&&draft.document.wrapEastWest)x+=Math.round((previous.x-x)/draft.document.width)*draft.document.width;
  if(next.length>=128)throw Error("Finish this outline; it has reached 128 corners.");next.push({x,y:point.y});
  return{draft:{...draft,sketch:{kind,layer,points:next,tile:draft.sketch?.tile??tile}},selected};
 }
 const feature=(selected&&draft.document.geography?.find(f=>f.id===selected))||featureAt(draft,layer,points[0],tolerance);if(!feature)return{draft};
 if(tool==="select-feature")return{draft,selected:featureAt(draft,layer,point,tolerance)?.id};
 let dx=point.x-points[0].x;if(draft.document.wrapEastWest)dx-=Math.round(dx/draft.document.width)*draft.document.width;const dy=point.y-points[0].y;
 return{selected:feature.id,draft:editFeature(draft,feature.id,f=>{
  if(tool==="move-feature")return moveGeographicFeature(f,dx,dy);
  const vertices=featurePoints(f),closest=vertices.map((p,n)=>({n,d:Math.hypot(p.x-points[0].x,p.y-points[0].y)})).sort((a,b)=>a.d-b.d)[0];if(closest.d>tolerance)throw Error("Start the drag on a corner. Zoom closer for precise editing.");
  return "points"in f?{...f,points:f.points.map((p,n)=>n===closest.n?{x:p.x+dx,y:p.y+dy}:p)}:{...f,point:{x:f.point.x+dx,y:f.point.y+dy}};
 })};
}
export function finishFeature(draft:MapDraft):{draft:MapDraft;id:string}{
 const sketch=draft.sketch;if(!sketch)throw Error("Click the map to start a feature.");
 const id=crypto.randomUUID(),common={id,layer:sketch.layer,name:sketch.kind==="label"?"New label":"New "+sketch.kind,classification:"",geographyId:null,visible:true,protected:false,minZoom:.00001,maxZoom:8};
 const feature:MapGeographicFeature=sketch.kind==="terrain"?{...common,kind:"terrain",points:sketch.points,tile:sketch.tile}:sketch.kind==="boundary"?{...common,kind:"boundary",points:sketch.points,closed:false,color:"#e9dfbd",width:2}:sketch.kind==="label"?{...common,kind:"label",point:sketch.points[0],size:20,color:"#f4e5bd"}:{...common,kind:"marker",point:sketch.points[0],size:24,tile:sketch.tile};
 const document=mapDocument.parse({...draft.document,constructionVersion:2,geography:[...draft.document.geography??[],feature]});const next={...draft,document};delete next.sketch;return{draft:next,id};
}
