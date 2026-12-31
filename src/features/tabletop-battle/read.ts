import {exposures} from "./exposure";
import "server-only";
import {sql} from "drizzle-orm";
import {rows,roster,type Context,type Tx} from "@/features/tabletop-session/authority";
import {listCreatureCatalogInTransaction} from "@/features/tabletop-operations/creature-spawn-service";
import {readTimingLimbsInTransaction} from "@/features/tabletop-operations/combat-injury-timing-service";
import {index} from "@/features/tabletop-map/model";
import {entries} from "./timeline";
import {current,history} from "./records";
import {grappleCost} from "@/features/tabletop-operations/round-continuity";
import {recognized,actor,nextEvent,ordinary,unresolved,type Actor,type Battle} from "./state";
import {decisions} from "./resolve";
import {windows} from "./response";
import {movement} from "./conditions";
import {blank} from "./policy";
import {choices} from "./flow";

async function setup(tx:Tx,c:Context){
  const creatures=(await listCreatureCatalogInTransaction(tx,c.user,c.campaign)).map(({id,name,size})=>({id,name,size}));
  const people=(await roster(tx,c,c.scene)).filter(m=>!m.npc).map(({id,name})=>({id,name}));
  const prepared=await rows<{id:number;title:string;characters:number[];creatures:number[]}>(tx,sql`select e.id,e.title,
    array(select character_id from campaign_session_encounter_participant p where p.encounter_id=e.id and p.character_id>0) as characters,
    array(select creature_id from campaign_session_encounter_participant p where p.encounter_id=e.id and p.creature_id is not null) as creatures
    from campaign_session_encounter e where e.campaign_id=${c.campaign} and e.session_id=${c.session}
    and e.scene_id=${c.scene} and e.status='planned' and e.encounter_type='combat' order by e.sequence_number`);
  // Owner setup only. Saved groups are proposals, never a spawn instruction.
  const groups=await rows<{id:number;title:string;creature:number;quantity:number}>(tx,sql`
    select id,title,(details->>'creature')::int as creature,(details->>'quantity')::int as quantity
    from tabletop_preparation where campaign_id=${c.campaign} and session_id=${c.session}
      and kind='group' and (scene_id is null or scene_id=${c.scene}) and details->>'creature' is not null
    order by id desc`);
  return {people,creatures,prepared,groups:groups.filter(g=>creatures.some(p=>p.id===g.creature))};
}

export type Sight={map:string;width:number;visible:Set<number>};
export function apparent(a:Actor,sight?:Sight,observer?:Actor){
  return recognized(a,observer)&&!a.absent&&!a.waiting&&(!sight||!!a.at&&sight.visible.has(index(a.at,sight.width)));
}
export function project(b:Battle,viewer?:number,sight?:Sight){
  const pending=ordinary(b);
  const event=nextEvent(b);
  const observer=viewer?b.actors.find(a=>a.id===viewer):undefined;
  const participants=b.actors.filter(a=>!viewer||a.id===viewer||apparent(a,sight,observer)).map(a=>{
    const own=viewer===a.id;
    const controls=viewer?own:!a.player;
    const row=b.engine.participants.find(p=>p.characterId===a.id);
    const span=b.engine.pendingActions.find(p=>p.actorCharacterId===a.id&&(p.status==="active"||p.status==="interrupted"));
    const state=a.waiting?"Arriving":a.absent?"Away":(a.unable&&viewer&&!own?"Unavailable":a.unable)??(a.frozen?"Paralyzed":a.disposition?"Decision needed":
      span?"Committed":row?.participationStatus);
    return {id:a.id,name:a.name,side:a.side,at:a.at,width:a.width,height:a.height,own,state,held:(!viewer||own)&&!!a.heldBy,
      hidden:viewer?undefined:a.hidden,player:!!a.player,initiative:b.responding?.prior[a.id]??row?.currentInitiative,
      current:b.responding?.prior[a.id]!==undefined||pending.includes(a.id)||b.sealed.some(s=>s.actor===a.id),controls,decide:controls&&!!a.disposition,
      options:controls&&row?choices(b,a.id):[],
      detail:!viewer||own?{loadNotice:"",movement:a.capacity.movementMode,speed:a.capacity.baseMovement,allocation:row?.normalTotalInitiative??a.capacity.normalTotalInitiative,
        locked:b.responding?.prior[a.id]!==undefined||b.sealed.some(s=>s.actor===a.id),pending:span?{moving:span.actionKind==="tactical-move"&&span.status==="active",label:span.label,spent:span.initiativeSpent,left:span.remainingInitiativeCost}:undefined}:undefined};
  });
  const {timelineInitiative:point,roundNumber:round}=b.engine.runtime;
  return {title:b.title,round,point,paused:b.paused,ended:b.ended,participants,
    rulings:viewer?undefined:b.rulings?.map(r=>{
      const w=b.work.find(w=>w.id===r.work)!;
      return {...r,action:w.label,by:w.actor,against:w.contest!.target};
    }),
    conflict:viewer?undefined:b.conflict?.tied,locked:!viewer&&b.sealed.length>0,
    next:viewer?undefined:b.rulings?.length||b.conflict||b.actors.some(a=>a.disposition!==undefined)||pending.length||b.sealed.length?"Choose":
      event.kind!=="none"?"Advance":b.ended?"Reconcile":"Round",
    feet:b.field?.feet};
}
export async function viewBattle(tx:Tx,c:Context,viewer?:number,sight?:Sight,fighting?:Set<number>){
  const saved=await current(tx,c);
  const b=saved?.data;
  if(!b||b.reconciled)return viewer?undefined:{kind:"setup" as const,token:b?.token,setup:await setup(tx,c)};
  if(c.scene===b.scene)for(const a of b.actors)if(!a.player)fighting?.add(a.id);
  if(c.scene!==b.scene||b.field?.map!==sight?.map||viewer&&!b.actors.some(a=>a.id===viewer&&a.player===c.user)){
    // The facilitator may have reopened at the entrance or be following a
    // different group. Never send an anchor to Players or Player previews.
    if(!viewer&&c.scene===b.scene&&b.field){
      const anchor=b.actors.find(a=>a.player&&!a.absent&&a.at);
      if(anchor)return {kind:"waiting" as const,resume:anchor.id};
    }
    return {kind:"waiting" as const};
  }
  const active=project(b,viewer,sight);
  const pending=await windows(tx,b,c);
  const outcomes=!viewer&&!pending.length&&!b.conflict&&!b.rulings?.length?await decisions(tx,b):[];
  if(unresolved(b).length&&!viewer)active.next="Resolve";
  if(pending.length){
    active.next=viewer?undefined:"Respond";
    for(const person of active.participants)person.options=[];
  }
  const responses=pending.flatMap(w=>{
    if(viewer&&(viewer!==w.responder||w.requiresReview))return [];
    const attacker=active.participants.find(p=>p.id===w.attacker);
    const work=b.work.find(item=>item.id===w.work);
    const mayHelp=!viewer&&w.responder!==w.target&&!work?.aim&&!work?.review?.areas?.length&&work?.review?.targets?.length!==0;
    return [{mayHelp,tackle:!!w.opposes,canTackle:!viewer&&!!w.partner,id:w.id,actor:w.responder,name:actor(b,w.responder).name,review:w.requiresReview,blocked:w.blocked,
      controls:viewer?viewer===w.responder:!actor(b,w.responder).player,attacker:attacker?.name}];
  });
  const injuries:Record<number,Awaited<ReturnType<typeof readTimingLimbsInTransaction>>>={};
  for(const p of active.participants){
    const choosing=p.options.some(o=>o.source==="hold");
    // Show the same load and rate to the facilitator at the player's turn.
    // Only the owner of an action receives its actual choices.
    if(!choosing && !(!viewer && b.field && p.player && p.current && p.state==="active"))continue;
    if(p.detail&&b.field){
      try{
        const capacity=await movement(tx,c,actor(b,p.id),b,"snapshot");
        p.detail.speed=capacity.baseMovement;
        p.detail.loadNotice=viewer?capacity.load.notice:capacity.load.notice.replace("Ask the G.O.D. to review missing weights or partial increments.","Use Manage participant → Review uncertain carried weight.");
        if(capacity.baseMovement<=0)p.options=p.options.filter(o=>o.source!=="move");
        p.detail.movement=capacity.movementMode;
      }catch(error){
        if(!(error instanceof Error)||!error.message.includes("Movement mode"))throw error;
        p.options=p.options.filter(o=>o.source!=="move");
      }
    }
    if(!choosing)continue;
    injuries[p.id]=await readTimingLimbsInTransaction(tx,b.encounter,p.id);
    for(const o of p.options)if(["Grapple","Strength","Grappling"].includes(o.source)){
      try{
        const self=actor(b,p.id);
        o.cost=self.heldBy&&actor(b,self.heldBy).frozen?1:grappleCost(self.hands??"",injuries[p.id]);
      }
      catch{o.label+=" · Review hands";o.cost=-1;}
    }
  }
  const records=await history(tx,c,b.encounter);
  const events=entries(records,b.actors,viewer,c.user);
  const costs=b.costs?.filter(r=>ordinary(b).includes(r.actor)&&(viewer?r.actor===viewer:r.approved===undefined));
  const distances=b.distances?.filter(r=>ordinary(b).includes(r.actor)&&(viewer?viewer===r.actor&&active.participants.some(a=>a.id===r.target):r.accepted===undefined));
  const control=b.control??blank();
  const mine=viewer?control.standing[viewer]:undefined;
  const standing=mine?.owner===c.user?{ordinary:mine.ordinary,reaction:mine.reaction}:undefined;
  const automation=viewer?undefined:{revision:saved!.revision,settings:control.settings,actors:control.actors,
    permissions:Object.entries(control.standing).map(([id,s])=>({id:Number(id),ordinary:s.ordinary,reaction:s.reaction}))};
  const dice=b.actors.flatMap(a=>a.player&&!a.waiting&&!a.absent&&(!viewer||a.id===viewer)?[{
    id:a.id,name:a.name,enforced:a.enforced,mode:a.dice?.mode??"private",
    selected:viewer?a.dice?.people.flatMap(p=>active.participants.some(q=>q.id===p.id)?[p.id]:[])??[]:[],
  }]:[]);
  return {kind:"battle" as const,token:b.token,exposures:viewer?undefined:await exposures(tx,b),dice,standing,automation,costs,distances,injuries,responses,outcomes,setup:viewer?undefined:await setup(tx,c),events,...active};
}
export type BattleView=Awaited<ReturnType<typeof viewBattle>>;
