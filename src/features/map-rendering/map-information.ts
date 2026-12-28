import {linePoints,mapMutation,type MapDraft} from "./map-edit";
import type {MapMechanics} from "./map-mechanics";
import type {MapSelection} from "./map-operations";
import type {MapPoint} from "./model";

export const informationPresets:Record<string,MapMechanics>={
 Wall:{wall:true,passability:"blocked",obstructsVisibility:true},
 Doorway:{door:"open",interactive:true,passability:"open"},
 "Difficult terrain":{classification:"Difficult terrain",movementNotes:"Difficult ground"},
 Water:{classification:"Water"},Bridge:{classification:"Bridge",passability:"open"},
 "Secret entrance":{door:"closed",interactive:true,notes:"Secret entrance",obstructsVisibility:true},
};
export type InformationTool="brush"|"line"|"erase";
export function informationStroke(draft:MapDraft,layer:string,points:MapPoint[],tool:InformationTool){
 const cells=new Set<number>(),doc=draft.document;
 const path=tool==="line"?[points[0],points.at(-1)!]:points;
 let work=0;
 for(let i=1;i<path.length;i++){
  linePoints(path[i-1],path[i],(x,y)=>{
   if(++work>100000)throw Error("Use a shorter stroke.");
   if(doc.wrapEastWest)x=(x%doc.width+doc.width)%doc.width;
   if(x>=0&&x<doc.width&&y>=0&&y<doc.height)cells.add(y*doc.width+x);
  });
 }
 return {layer,cells:[...cells]};
}
export async function writeInformation(draft:MapDraft,selection:MapSelection,value:MapMechanics|null){
 if(!selection.cells.length||selection.cells.length>16384)throw Error("Choose 1 to 16,384 cells at once.");
 const layer=draft.document.layers.find(l=>l.id===selection.layer);
 if(!layer?.visible||layer.locked)throw Error("Show and unlock the selected drawing layer first.");
 const mutation=mapMutation(draft);
 for(const n of selection.cells)mutation.metadata(layer.id,n%draft.document.width,Math.floor(n/draft.document.width),value);
 return mutation.finish();
}
export function informationColor(m:MapMechanics){
 return m.wall?0xf47377:m.door?0xffd371:m.classification==="Water"?0x4bbaff:m.passability==="open"?0x55e9a0:0xb796ff;
}
export function* informationCells(draft:MapDraft,layer:string,area:{x0:number;y0:number;x1:number;y1:number}){
 if(!draft.document.layers.some(l=>l.id===layer&&l.visible))return;
 for(let cy=Math.floor(area.y0/32);cy<=Math.floor(area.y1/32);cy++)for(let cx=Math.floor(area.x0/32);cx<=Math.floor(area.x1/32);cx++){
  const hash=draft.document.chunks[[layer,cx,cy].join(":")];
  const body=draft.bodies[hash];
  if(!body)continue;
  for(const [n,m] of Object.entries(body.mechanics)){
   const x=cx*32+Number(n)%32,y=cy*32+Math.floor(Number(n)/32);
   if(x>=area.x0&&x<=area.x1&&y>=area.y0&&y<=area.y1)yield {x,y,color:informationColor(m)};
  }
 }
}
