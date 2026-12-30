import "server-only";
import type {Tx,Context} from "@/features/tabletop-session/authority";
import type {Battle,Entry} from "@/features/tabletop-battle/state";
import {interactions,save} from "@/features/tabletop-interaction/records";
import {fire} from "./danger";
import {overlap} from "./hazard-policy";

export async function roundWeather(tx:Tx,c:Context,b:Battle){
  const {revision,data}=await interactions(tx,c);
  const key=b.encounter+":"+b.engine.runtime.roundNumber;
  const events:Entry[]=[];
  for(const h of data.hazards??[]){
    if(h.state!=="Armed"||h.trigger!=="round"||h.lastRound===key||h.field?.map!==b.field?.map)continue;
    const exposed=b.actors.filter(a=>!a.absent&&!a.waiting&&(!h.field||a.at&&overlap(h,a.at,a)))
      .map(a=>({id:a.id,owner:a.player??""}));
    if(await fire(tx,c,h,exposed,"Round "+b.engine.runtime.roundNumber,b.encounter)){
      h.lastRound=key;
      events.push({summary:h.name+" · Round effect",actors:exposed.map(a=>a.id),private:true,evidence:{source:h.id,hit:h.hits,key}});
    }
  }
  if(events.length)await save(tx,c,revision,data);
  return events;
}
