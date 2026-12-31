import "server-only";
import {randomUUID} from "node:crypto";
import {ensure,roster,type Tx,type Context} from "@/features/tabletop-session/authority";
import {adjudicate,queue} from "./adjudication";
import {guardPlay,guardRuling,withEnvironmentalRuling} from "@/features/tabletop-multiplayer/state";
import {current,persist,recordEvents} from "@/features/tabletop-battle/records";
import {withBattleRules} from "@/features/tabletop-battle/authority";
import {interactions,logEvent,save} from "@/features/tabletop-interaction/records";
import {includes} from "@/features/tabletop-interaction/model";
import {catalog} from "@/features/tabletop-interaction/inventory";
import {selected} from "@/features/tabletop-map/binding";
import {loadPin,room,mapsReady,store} from "@/features/tabletop-map/records";
import {fire,settleHazards} from "./danger";
import {contact,known,battleOccupants,sceneOccupants,grant,reset} from "./hazard-policy";
import {handle,apply} from "./handling";
import type {Order,Hazard} from "./hazard-model";

export async function manageHazards(tx:Tx,c:Context,o:Order){
  ensure(c.session&&c.scene&&await mapsReady(tx));
  const prep=c.sceneStatus==="planned"&&c.status!=="completed";
  ensure(prep?!c.player:c.status==="active"&&c.sceneStatus==="active");
  if(!prep&&(o.op==="adjudicate"||o.op==="manage"&&o.decision!=="Trigger"&&o.decision!=="Tick"))await guardRuling(tx,c);
  else if(!prep)await guardPlay(tx,c.session,{session:c.session,revision:c.playRevision??0});
  const stored=await interactions(tx,c);
  const data=stored.data,list=data.hazards??=[];
  const roomState=await room(tx,c);
  const party=(await roster(tx,c,c.scene)).filter(m=>!m.npc);
  const saved=!prep?await current(tx,c,true):undefined;
  const battle=saved&&!saved.data.reconciled?saved.data:undefined;
  if(battle)ensure(!c.player&&battle.scene===c.scene&&(o.op==="adjudicate"||!battle.paused&&!battle.ended&&!battle.sealed.length&&!battle.responding&&!battle.conflict&&!battle.rulings?.length),
    "Finish current decisions and resume combat before changing the environment.");
  let message="Hazard updated.";
  if(o.op==="adjudicate"){
    const event=data.events?.find(e=>e.id===o.event);
    ensure(event&&event.encounter===battle?.encounter);
    if(o.choice!=="dismiss"&&o.choice!=="cancel"){
      const source=list.find(h=>h.id===event.hazard);
      ensure(source?.field);
      await selected(tx,c,source.field,data);
    }
    const candidate=roomState?.data.locations[event.actor.id];
    if(roomState&&candidate?.owner===event.actor.owner&&!["reveal","reaction","roll"].includes(o.choice)){
      // Invalidate even a click sent while the facilitator was ruling.
      candidate.step++;
      await store(tx,c,"scene",roomState.revision,roomState.data);
    }
    message=await adjudicate(tx,c,data,o,party,roomState?.data,async h=>{
      const targets=battle?battleOccupants(h,battle):sceneOccupants(h,party,data,roomState?.data);
      const commit=async()=>{
        ensure(await fire(tx,c,h,targets,o.reason,battle),"Nobody remains in the affected area. Dismiss the event or review the outcome.");
        if(battle)await settleHazards(tx,c,battle);
      };
      if(battle)await withBattleRules(tx,c,battle,commit);
      else await withEnvironmentalRuling(tx,c,targets.map(m=>m.id),commit);
    });
  }else if(o.op==="add"){
    ensure(!c.player&&list.length<64,"Check the number of hazards in this Scene.");
    ensure(o.location===undefined||o.damage,"Enter the final damage for this hit location.");
    ensure(!o.once||!o.limit,"A single-use source stops at the first trigger.");
    if(o.tool)ensure((await catalog(tx,c)).some(i=>i.id===o.tool));
    ensure(!o.blocked||o.field&&!o.hidden&&o.trigger!=="entry","A blocking area must be visible and cannot also trigger on entry.");
    if(o.field){
      const f=o.field;
      const {area}=await selected(tx,c,f,data);
      ensure(area.inside(f.from)&&area.inside(f.to)&&f.from.x<=f.to.x&&f.from.y<=f.to.y,"Use top left and bottom right within this map.");
      ensure((1+f.to.x-f.from.x)*(1+f.to.y-f.from.y)<=4096,"Select an area of up to 4,096 cells.");
    }else ensure(o.trigger!=="entry","Place an entrance trigger on a map.");
    if(!prep)ensure(!!o.field===!!roomState);
    const h:Hazard={...o,id:randomUUID(),by:c.user,version:1,state:"Armed",attempts:[],readers:[],bypassed:[],hits:0};
    list.push(h);
    if(!prep)await logEvent(tx,c,"Placed "+h.kind,h.name+" · "+h.reason);
    message=prep?"Hazard prepared for this Scene.":"Hazard placed.";
  }else{
    const h=list.find(h=>h.id===o.id&&h.version===o.version);
    ensure(h);
    if(o.op==="share"){
      const m=party.find(p=>p.id===c.player&&p.owner===c.user);
      ensure(m&&known(h,m)&&!prep&&h.field);
      const pos=roomState?.data.locations[m.id];
      ensure(pos&&pos.owner===m.owner&&pos.map===h.field.map);
      if(o.mark!==undefined){
        ensure(!o.activate&&!o.with);
        if(o.mark){
          const field=await selected(tx,c,h.field,data);
          ensure(contact(h,pos,field.area,field.vision(pos,m)));
          grant(h.marked??=[],m);
        }else h.marked=h.marked?.filter(r=>!includes([r],m));
        message=o.mark?"Danger marked on your map.":"Personal mark removed.";
      }else if(o.activate){
        const field=await selected(tx,c,h.field,data);
        ensure(h.state==="Armed"&&contact(h,pos,field.area,field.vision(pos,m)));
        await queue(tx,c,data,h,m,pos,"activate");message="Intention sent for a ruling.";
      }else{
        const recipient=party.find(p=>p.id===o.with);ensure(recipient);
        grant(h.readers,recipient);message="Warning shared with that Character.";
      }
      h.version++;
    }else if(o.op==="attempt"){
      const m=party.find(m=>m.id===c.player&&m.owner===c.user);
      ensure(m&&known(h,m)&&!prep);
      const p=roomState?.data.locations[m.id];
      const field=p?await selected(tx,c,{map:p.map,pin:o.pin},data):undefined;
      ensure(roomState?p&&p.owner===c.user&&p.step===o.step:!o.step&&!o.pin);
      ensure(contact(h,p,field?.area,p&&field?.vision(p,m)));
      const result=await handle(tx,c,h,m,o.verb);
      message=result==="Review"?"Waiting for a ruling.":result==="Allowed"?"Action recorded.":"Attempt unsuccessful.";
    }else{
      const d=o.decision;
      ensure(d==="Expose"||!data.events?.some(e=>e.hazard===h.id),"Finish the pending decision for this source first.");
      ensure(!c.player&&(!prep||d==="Retire"));
      if(h.field&&d!=="Retire"){
        const pin=await loadPin(tx,c.campaign,h.field.map);ensure(pin?.data.active);
        await selected(tx,c,{map:h.field.map,pin:pin.revision},data);
      }
      const m=party.find(m=>m.id===o.character);
      ensure(!o.character||m,"Choose a Character in this Scene.");
      ensure(h.state!=="Destroyed"||d==="Retire");
      if(d==="Retire")data.hazards=list.filter(l=>l!==h);
      else if(d==="Destroy")h.state="Destroyed";
      else if(d==="Disarm"){h.state="Disarmed";h.attempts=[];}
      else if(d==="Reset")reset(h);
      else if(d==="Trigger"||d==="Tick"){
        ensure(!battle||d!=="Tick","During combat, advance environmental time through Initiative.");
        const all=battle?battleOccupants(h,battle):sceneOccupants(h,party,data,roomState?.data);
        const targets=h.field||!m?all:all.filter(x=>x.id===m.id);
        const execute=async()=>{
          const result=await fire(tx,c,h,targets,d+" · "+o.reason,battle);
          if(battle)await settleHazards(tx,c,battle);
          return result;
        };
        const hit=battle?await withBattleRules(tx,c,battle,execute):await execute();
        ensure(hit,"No eligible participants are in this area.");
      }else if(d==="Expose"){
        for(const p of m?[m]:party)grant(h.readers,p);
      }else{
        ensure(m);
        const event=h.attempts.find(a=>includes([a.actor],m)&&a.status===(d==="Allow retry"?"Failed":"Review"));
        ensure(event,"Choose a matching attempt.");
        if(d==="Allow retry")h.attempts=h.attempts.filter(a=>a!==event);
        else if(d==="Decline")event.status="Failed";
        else{
          const p=roomState?.data.locations[m.id];
          const pin=p&&await loadPin(tx,c.campaign,p.map);
          const field=p&&pin&&await selected(tx,c,{map:p.map,pin:pin.revision},data);
          ensure(event.verb==="Detect"||(!roomState||p?.owner===m.owner)&&contact(h,p,field?.area,p&&field?.vision(p,m)),"The Character is no longer there.");
          await apply(tx,h,event);
        }
      }
      h.version++;
      if(!prep)await logEvent(tx,c,d+" · "+h.name,o.reason,m?.id);
    }
  }
  await save(tx,c,stored.revision,data);
  if(battle&&saved){
    battle.token=randomUUID();
    await persist(tx,c,saved.revision,battle);
    await recordEvents(tx,c,saved.revision,battle,[{summary:message,actors:[],private:true,evidence:o}]);
  }
  return {message};
}
