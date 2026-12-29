import {terrain} from "./terrain";
import type {Source} from "./source";
import type {Edge,Point,Publication} from "./model";

// A sparse World can be 32768 cells wide. Bound collision probes even on maps
// whose nearest authored road is far outside the central window.
export function suggestEntry(source:Source,edges:Edge[],prior?:Publication){
  const d=source.document;
  const centre={x:Math.floor(d.width/2),y:Math.floor(d.height/2)};
  const candidates:Point[]=[];
  if(prior)candidates.push(prior.entry);
  candidates.push(centre,...edges.map(e=>e.from));
  for(const [key,hash] of Object.entries(d.chunks)){
    const [,cx,cy]=key.split(":");
    for(const [cell,mechanics] of Object.entries(source.bodies[hash].mechanics)){
      if(mechanics.passability==="open"||mechanics.door==="open"){
        candidates.push({x:Number(cx)*32+(Number(cell)%32),y:Number(cy)*32+Math.floor(Number(cell)/32)});
        break;
      }
    }
    if(candidates.length>320)break;
  }
  for(let r=1;r<=5;r++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
    if(Math.max(Math.abs(x),Math.abs(y))===r)candidates.push({x:centre.x+x,y:centre.y+y});
  }
  for(const floor of prior?[prior.floor]:["marked","open"] as const){
    const area=terrain(source,{floor,sight:prior?.sight??6});
    const entry=candidates.find(p=>area.cell(p).clear);
    if(entry)return {floor,entry,found:true};
  }
  return {floor:prior?.floor??"marked",entry:centre,found:false};
}
