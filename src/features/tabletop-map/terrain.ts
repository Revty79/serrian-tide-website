import { MapTerrainIndex } from "@/features/map-rendering/map-geography";
import { structureBounds } from "@/features/map-rendering/map-structures";
import type { MapMechanics } from "@/features/map-rendering/map-mechanics";
import type { Source } from "./source";
import {index, type Settings,type Point} from "./model";

// Only the server sees collisions, concealed structures and authored notes.
export function terrain(source:Source,settings:Pick<Settings,"floor"|"sight">,doors:ReadonlyMap<number,boolean>=new Map()){
  const doc=source.document,{width,height}=doc;
  const planes=new MapTerrainIndex(doc);
  const boxes=doc.objects.filter(o=>Object.keys(o.mechanics).length||o.structure).map(o=>({o,b:structureBounds(o)}));
  const cache=new Map<number,{clear:boolean;opaque:boolean;barrier:boolean}>();
  const wrap=(x:number)=>doc.wrapEastWest?(x%width+width)%width:x;
  function inside({x,y}:Point){return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<width&&y>=0&&y<height;}
  function cell(p:Point){
    if(!inside(p))return {clear:false,opaque:true,barrier:true};
    const key=index(p,width),prev=cache.get(key);if(prev)return prev;
    const {x,y}=p;
    const door=doors.get(key);
    let solid=false,blocked=false,opaque=false,open=settings.floor==="open";
    function check(m?:MapMechanics,role?:string){
      // A runtime door can replace only the door itself, never a second
      // wall, private floor plan, hazard or another layer's obstruction.
      if(door!==undefined&&(m?.door==="closed"||m?.door==="open"||role==="door")&&!m?.hazard&&role!=="wall"){
        open=true;return;
      }
      if(m?.passability==="open"||m?.door==="open"||["corridor","room","opening","stairs"].includes(role??""))open=true;
      const barrier=role==="wall"||m?.wall||m?.door==="closed"||(role==="door"&&m?.door!=="open");
      if(barrier||role==="window")solid=true;
      if(barrier||m?.obstructsVisibility)opaque=true;
      if(barrier||role==="window"||m?.hazard||m?.passability==="blocked")blocked=true;
    }
    for(const layer of doc.layers){
      const hash=doc.chunks[`${layer.id}:${Math.floor(x/32)}:${Math.floor(y/32)}`];
      if(hash){
        const body=source.bodies[hash];
        if(!body)throw Error("Missing map body.");
        check(body.mechanics[(y%32)*32+x%32]);
      }
      const f=planes.featureAtCell(layer.id,x,y);
      if(f?.protected||f?.geographyId&&source.hidden.has(f.geographyId)){solid=true;blocked=true;opaque=true;}
      check(f?.mechanics,f?.floorPlan?.role);
    }
    for(const {o,b} of boxes)if(y+1>b.y0&&y<b.y1&&[x,...doc.wrapEastWest?[x-width,x+width]:[]].some(n=>n+1>b.x0&&n<b.x1)){
      if(o.structure?.protected){solid=true;blocked=true;opaque=true;}
      check(o.mechanics);
    }
    const result={clear:open&&!blocked&&door!==false,opaque:opaque||door===false,barrier:solid||door===false};cache.set(key,result);return result;
  }
  function visible(origin:Point){
    const seen=new Set<number>();
    const r=settings.sight;
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
      if(dx*dx+dy*dy>r*r)continue;
      const end={x:wrap(origin.x+dx),y:origin.y+dy};
      if(!inside(end))continue;
      let a=origin.x,b=origin.y,i=0,j=0,clear=true;
      const nx=Math.abs(dx),ny=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy);
      while(i<nx||j<ny){
        const side=(1+2*i)*ny-(1+2*j)*nx;
        if(side===0&&(cell({x:wrap(a+sx),y:b}).opaque||cell({x:wrap(a),y:b+sy}).opaque)){clear=false;break;}
        if(side<=0){a+=sx;i++;}
        if(side>=0){b+=sy;j++;}
        if((i<nx||j<ny)&&cell({x:wrap(a),y:b}).opaque){clear=false;break;}
      }
      if(clear)seen.add(index(end,width));
    }
    return seen;
  }
  return {inside,cell,visible,wrap,width,height};
}
export type Terrain=ReturnType<typeof terrain>;
