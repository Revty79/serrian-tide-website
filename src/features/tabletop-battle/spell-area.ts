import type {Point} from "@/features/tabletop-map/model";
import type {Actor} from "./state";

export type SpellArea={from:Point;to:Point};
export function affectedActors(actors:Pick<Actor,"at"|"id"|"width"|"height"|"absent"|"waiting">[],regions:SpellArea[],board:{width:number;height:number}){
  if(!regions.length||regions.some(({from,to})=>from.x>to.x||from.y>to.y||from.x<0||from.y<0||
    to.x>=board.width||to.y>=board.height))throw new Error("Place the spell inside the current map, from top left to bottom right.");
  return actors.filter(a=>!a.absent&&!a.waiting&&regions.some(({from,to})=>a.at&&a.at.x<=to.x&&a.at.y<=to.y&&
    a.at.x+a.width>from.x&&a.at.y+a.height>from.y)).map(a=>a.id);
}
