import "server-only";
import {createHash} from "node:crypto";
import {ensure,authorize,type Context,type Tx} from "@/features/tabletop-session/authority";
import {index} from "@/features/tabletop-map/model";
import {stepVector} from "@/features/tabletop-map/travel";
import {initiativeAffordabilityIssue} from "@/features/tabletop-operations/initiative-affordability";
import {actor,initiative,nextEvent,ordinary,ready,unresolved,type Battle,type Actor,type Entry,type Locked} from "./state";
import {choices} from "./flow";
import {site} from "./admission";
import {list,inspectSource} from "./source";
import {planRoutes} from "./path-service";
import {prepareResponses,windows} from "./response";
import {effective,blank,functions,type FunctionKey,type Routine} from "./policy";
import type {Order} from "./model";

type Change=Extract<Order,{op:"policy"|"assign"|"standing"|"take"}>;
export function configure(b:Battle,c:Context,o:Change):Entry[]{
  ensure(!b.ended);
  const policy=b.control??=blank();
  const prior=structuredClone(policy);
  if(o.op==="standing"){
    ensure(c.player===o.actor&&actor(b,o.actor).player===c.user);
    const {actor:id,ordinary,reaction}=o;
    if(ordinary==="ask"&&reaction==="ask")delete policy.standing[id];
    else policy.standing[id]={owner:c.user,ordinary,reaction};
    return [{summary:actor(b,id).name+" changed their standing orders.",actors:[id],
      evidence:{prior:prior.standing[id],order:o,owner:c.user},private:true}];
  }
  ensure(!c.player);
  if(o.op==="policy"){
    policy.settings=o.settings;
    return [{summary:"Automation changed to "+o.settings.preset+" with "+Object.keys(o.settings.overrides).length+" exceptions.",
      actors:[],private:true,evidence:{prior:prior.settings,order:o}}];
  }
  ensure(new Set(o.actors).size===o.actors.length);
  for(const id of o.actors){
    const a=actor(b,id);
    ensure(!a.player,"A Player sets their own preferences.");
    if(o.op==="take"){
      const rule=policy.actors[id];
      ensure(rule,"Give the NPC instructions before switching control.");
      rule.manual=o.manual;
    }else{
      const {foes,behavior,reaction,overrides}=o;
      const aimed=behavior==="strike"||behavior==="approach";
      ensure(aimed===!!foes.length&&new Set(foes).size===foes.length,"Select the opponents for this behavior.");
      ensure(!aimed||!!b.field,"Confirm position manually in mapless play.");
      ensure(foes.every(f=>!o.actors.includes(f)&&actor(b,f).side!==a.side),"Select opponents on another side.");
      policy.actors[id]={foes,behavior,reaction,overrides,manual:false};
    }
  }
  return [{summary:(o.op==="take"?(o.manual?"Manual control":"Restored instructions"):"Assigned instructions")+" · "+
    o.actors.map(id=>actor(b,id).name).join(", "),actors:o.actors,private:true,
    evidence:{prior:o.actors.map(id=>prior.actors[id]),order:o}}];
}

type Operation=Extract<Order,{op:"choose"|"respond"|"resolve"|"step"|"round"}>;
type Unit={order:Operation;summary:string;requires:FunctionKey[];routine?:Routine};
const wait=(reason:string)=>({kind:"wait" as const,reason});

async function pursue(tx:Tx,c:Context,b:Battle,a:Actor,routine:Routine):Promise<Unit>{
  const board=await site(tx,c,b.field);
  ensure(board&&a.at&&ready(a)&&!a.heldBy,"Review the map, movement and conditions first.");
  const {width}=board.area;
  const visible=board.vision(a.at,{id:a.id,owner:a.player??""});
  const from=a.at;
  // The actor knows only explicitly named, currently visible opponents.
  // No navigation, path search or probing beyond a visible adjacent step.
  const targets=routine.foes.flatMap(id=>{
    const t=actor(b,id);
    if(!t.at||t.hidden||t.waiting||t.absent||t.unable||t.side===a.side||!visible.has(index(t.at,width)))return [];
    const delta=stepVector(from,t.at,width,board.wrap);
    return [{t,delta,distance:Math.hypot(delta.x,delta.y)}];
  }).sort((a,b)=>a.distance-b.distance);
  ensure(targets.length,"No known opponent is in sight. Choose manually.");
  ensure(targets.length<2||targets[0].distance<targets[1].distance,"Two known opponents are equally close. Choose the target manually.");
  const {t,delta}=targets[0];
  const requires:FunctionKey[]=["actors","target"];
  const balance=initiative(b,a.id).currentInitiative;
  if(routine.behavior==="approach"){
    const x=from.x+Math.sign(delta.x);
    const point={x:board.wrap?(x+width)%width:x,y:from.y+Math.sign(delta.y)};
    ensure(visible.has(index(point,width)),"The next step is out of sight.");
    const locked:Locked={actor:a.id,pick:{source:"move",path:[point]}};
    await planRoutes(tx,c,b,[locked]);
    ensure(locked.route&&!initiativeAffordabilityIssue(locked.route.cost,balance),"Not enough Initiative to approach.");
    return {routine,requires:[...requires,"route","path"],order:{op:"choose",actor:a.id,pick:locked.pick},
      summary:a.name+" moves one step toward "+t.name+" · "+locked.route.cost+" Initiative"};
  }
  const {options}=await list(tx,c,b,a.id);
  const attacks=options.filter(o=>!o.unavailable&&!o.preparation&&!o.position&&!o.missing&&o.rangeMode==="melee"
    &&o.reach!=null&&["weapon","creature-attack","race-natural-attack"].includes(o.kind));
  ensure(attacks.length<2,"More than one melee source is available. Choose the attack manually.");
  const attack=attacks[0];
  ensure(attack,"Choose an attack manually. Automatic strikes need a melee attack with known reach and check.");
  const selection={target:t.id,key:attack.key};
  const {review}=await inspectSource(tx,c,b,a.id,selection);
  ensure(review.melee&&review.cost>0&&!initiativeAffordabilityIssue(review.cost,balance),"Review the cost and reach.");
  return {routine,requires:[...requires,"attack"],order:{op:"choose",actor:a.id,pick:{source:"authored",use:{...selection,review:review.review}}},
    summary:a.name+" uses "+review.name+" against "+t.name+" · "+review.cost+" Initiative"};
}

export async function proposal(tx:Tx,c:Context,b:Battle,revision:number){
  ensure(!c.player);
  if(b.paused||b.ended)return wait("Combat is paused or has ended.");
  if(b.conflict||b.rulings?.length||b.actors.some(a=>a.disposition!==undefined))return wait("Resolve the pending decision first.");
  const policy=b.control??blank();
  function instructions(a:Actor){
    const standing=policy.standing[a.id];
    if(a.player)return standing?.owner===a.player?{behavior:standing.ordinary,reaction:standing.reaction,routine:undefined}:undefined;
    const routine=policy.actors[a.id];
    return routine&&!routine.manual?{...routine,routine}:undefined;
  }
  function propose({order,summary,requires,routine}:Unit){
    // Automation can trip a hazard by arriving or by starting a fresh Round.
    // Do not infer approval from permission to advance Initiative alone.
    if(order.op==="step"||order.op==="round")requires.push("environment");
    const level=effective(policy.settings,requires,routine);
    if(level==="manual")return wait("Manual action needed · "+requires.filter(k=>effective(policy.settings,[k],routine)==="manual").map(k=>functions[k]).join(", "));
    const fingerprint=createHash("sha256").update(JSON.stringify([b.encounter,b.token,revision,level,requires,order,summary])).digest("hex");
    return {kind:"ready" as const,summary,level,fingerprint,order,requires};
  }
  const responses=await windows(tx,b,c);
  if(responses.length){
    for(const r of responses){
      if(r.requiresReview||r.opposes||b.interventions?.[r.id]||r.target!==r.responder)return wait("Review the pending response.");
      const a=actor(b,r.responder);
      const rule=instructions(a);
      if(!rule||rule.reaction==="ask")return wait(a.name+" needs to respond.");
    }
    const r=responses[0],a=actor(b,r.responder);
    const rule=instructions(a)!;
    const options=await prepareResponses(tx,c,b,r);
    const option=options.choices.find(item=>item.key===rule.reaction);
    if(!option)return wait(a.name+" needs to choose an available response.");
    return propose({routine:rule.routine,requires:["response","defense"],summary:a.name+" · "+option.label+" · "+option.cost+" Initiative",
      order:{op:"respond",actor:a.id,opportunity:r.id,choice:option.key}});
  }
  const due=unresolved(b);
  if(due.length){
    if(due.some(w=>w.plan||w.defense?.length||w.review?.areas?.length))return wait("Review outstanding effects, defenses or areas.");
    const requires:FunctionKey[]=["attack","defense","damage","armor","conditions","forced"];
    if(due.some(w=>w.review?.targets))requires.push("magic");
    return propose({requires,summary:"Resolve "+due.map(w=>w.label).join(", "),order:{op:"resolve"}});
  }
  const pending=ordinary(b);
  if(pending.length){
    if(b.costs?.some(r=>r.approved===undefined&&pending.includes(r.actor))||b.distances?.some(r=>r.accepted===undefined&&pending.includes(r.actor)))
      return wait("Review the requested costs or distances.");
    for(const id of pending){
      const a=actor(b,id);
      const rule=instructions(a);
      if(!rule||rule.behavior==="ask")return wait(a.name+" needs to choose.");
    }
    const a=actor(b,pending[0]);
    const {behavior,routine}=instructions(a)!;
    if(routine&&(behavior==="strike"||behavior==="approach"))return propose(await pursue(tx,c,b,a,routine));
    const pick=choices(b,a.id).find(o=>o.source===behavior);
    ensure(pick&&(behavior==="hold"||behavior==="pass"));
    return propose({routine,requires:[a.player?"flow":"actors"],summary:a.name+" · "+pick.label,
      order:{op:"choose",actor:a.id,pick:{source:behavior}}});
  }
  if(b.responding||b.sealed.length)return wait("Complete the simultaneous decisions.");
  const event=nextEvent(b);
  if(event.kind==="none"){
    if(!b.actors.some(a=>ready(a)||a.waiting))return wait("No active participants. Review the encounter.");
    return propose({requires:["round","conditions"],summary:"Begin Round "+(b.engine.runtime.roundNumber+1),order:{op:"round"}});
  }
  const requires:FunctionKey[]=["flow"];
  if("actionIds" in event&&b.work.some(w=>w.route&&event.actionIds.includes(w.id)))requires.push("path");
  return propose({requires,summary:"Advance to Initiative "+event.initiative,order:{op:"step"}});
}

// The G.O.D. can invoke only a current, specific approval. The command
// path always checks membership and still charges the original actor.
export async function approved(tx:Tx,c:Context,b:Battle,revision:number,o:Extract<Order,{op:"assist"}>){
  const p=await proposal(tx,c,b,revision);
  ensure(p.kind==="ready"&&p.fingerprint===o.fingerprint&&(!o.automatic||p.level==="automatic"),
    "That proposal changed. Review the table.");
  let context=c;
  const {order}=p;
  const a="actor" in order?actor(b,order.actor):undefined;
  if(a?.player){
    ensure(b.control?.standing[a.id]?.owner===a.player);
    context=await authorize(tx,{...c,user:a.player,player:a.id},"player",true);
  }
  const record:Entry={summary:(o.automatic?"Automatic":"Approved")+" · "+p.summary,actors:a?[a.id]:[],private:true,
    evidence:{level:p.level,functions:p.requires,order,requestedBy:c.user,authorizedBy:context.user}};
  return {context,order,record};
}
