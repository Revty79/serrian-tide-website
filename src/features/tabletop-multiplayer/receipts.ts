import type { Receipt } from "@/features/convergence/workspace/percentile";
import type { LiveData } from "./read";

export function visibleReceipts(own:readonly Receipt[], cards:NonNullable<LiveData>["cards"] = []):Receipt[]{
  const entries=new Map(own.map(r=>[r.id,r]));
  for(const card of cards){
    if(card.mine || entries.has(card.id))continue;
    entries.set(card.id,{
      id:card.id,sessionId:card.sessionId,method:card.method,
      visibility:card.public?"table":"private",status:card.voided?"voided":"recorded",
      label:(card.public?"Table roll by ":"Shared by ")+card.roller,
      effectiveResultTotal:card.corrections.at(-1)??card.original,
    });
  }
  return [...entries.values()].sort((a,b)=>b.id-a.id).slice(0,30);
}
