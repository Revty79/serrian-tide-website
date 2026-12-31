import "server-only";
import {allowed} from "@/features/tabletop-environment/hazard-policy";
import {warnBeforeEntry} from "@/features/tabletop-environment/adjudication";
import {enterHazards} from "@/features/tabletop-environment/danger";
import {endPendingInitiativeAction} from "@/features/tabletop-operations/initiative-runtime";
import {roll} from "./rolls";
import {measurePath} from "@/features/tabletop-operations/tactical-path";
import {readTimingLimbsInTransaction} from "@/features/tabletop-operations/combat-injury-timing-service";
import {ensure,type Context,type Tx} from "@/features/tabletop-session/authority";
import {save} from "@/features/tabletop-interaction/records";
import {canSee} from "@/features/tabletop-interaction/model";
import {stepVector} from "@/features/tabletop-map/travel";
import {index,same,type Point} from "@/features/tabletop-map/model";
import {observe} from "@/features/tabletop-environment/memory";
import {roster} from "@/features/tabletop-session/authority";
import {store} from "@/features/tabletop-map/records";
import {arrive} from "@/features/tabletop-map/motion-path";
import {site,occupies,type Site} from "./admission";
import {movement} from "./conditions";
import {recognized,actor,type Actor,type Battle,type Entry,type Locked} from "./state";
import {arrivals,competing,contest,land,overlaps} from "./travel";

type Board=NonNullable<Site>;
function convoy(b:Battle,a:Actor){
  return b.actors.filter(other=>other.heldBy===a.id&&!other.absent&&!other.waiting);
}
function carriedRoute(s:Board,b:Battle,a:Actor,path:Point[]){
  return convoy(b,a).map(passenger=>{
    ensure(passenger.at,"Place each captive on the map before moving.");
    const translated=[passenger.at];
    for(let i=1;i<path.length;i++){
      const d=stepVector(path[i-1],path[i],s.area.width,s.wrap);
      const previous=translated[i-1],x=previous.x+d.x;
      translated.push({x:s.wrap?(x+s.area.width)%s.area.width:x,y:previous.y+d.y});
    }
    const geometry=layout(s,b,passenger,false,a);
    measurePath(geometry,translated,1,[]);
    const to=translated[translated.length-1];
    return {passenger,from:passenger.at,to,box:{...to,width:passenger.width,height:passenger.height}};
  });
}
function layout(s:Board,b:Battle,a:Actor,preview:boolean,holder=a){
  const {area,field,table,scene}=s;
  const viewer=preview&&a.player?{id:a.id,owner:a.player}:undefined;
  const visible=a.player&&a.at?s.vision(a.at,{id:a.id,owner:a.player}):undefined;
  const moving=new Set([holder.id,...convoy(b,holder).map(p=>p.id)]);
  const occupants=b.actors.filter(p=>!moving.has(p.id)&&!p.waiting&&!p.absent&&(!viewer||recognized(p,a)));
  const occupied=new Set<number>();
  for(const [id,p] of Object.entries(table.locations))if(p.map===field.map&&!moving.has(Number(id)))occupied.add(index(p,area.width));
  for(const t of scene.targets){
    if(t.type!=="person"||t.where?.map!==field.map||viewer&&!canSee(t,viewer))continue;
    if(!b.actors.some(p=>p.id===t.person?.npc||p.id===t.saved))occupied.add(index(t.where,area.width));
  }
  return {width:area.width,height:area.height,wrap:s.wrap,feet:field.feet,footprint:{width:a.width,height:a.height},obstacles:[],
    clearCell(x:number,y:number){
      const code=index({x,y},area.width);
      return allowed(scene,field.map,{id:a.id,owner:a.player??""},{x,y})&&(!visible||visible.has(code))&&area.cell({x,y}).clear&&!occupied.has(code)&&!occupants.some(p=>occupies(p,x,y));
    }};
}

export async function planRoutes(tx:Tx,c:Context,b:Battle,group:Locked[]){
  if(!group.some(d=>d.pick.source==="move"))return;
  const s=await site(tx,c,b.field);
  ensure(s);
  for(const d of group){
    if(d.pick.source!=="move")continue;
    const a=actor(b,d.actor);
    ensure(a.at&&d.pick.path?.length);
    const capacity=await movement(tx,c,a,b);
    ensure(capacity.baseMovement>0,capacity.load.notice||"Review carried weight before movement.");
    const limbs=await readTimingLimbsInTransaction(tx,b.encounter,a.id);
    try{
      carriedRoute(s,b,a,[a.at,...d.pick.path]);
      const plan=measurePath(layout(s,b,a,true),[a.at,...d.pick.path],capacity.baseMovement,limbs);
      ensure(!d.route||d.route.cost===plan.cost);
      d.route={...plan,through:0};
    }catch{
      ensure(false,"That path is unavailable. Choose nearby clear squares or ask the G.O.D. to review movement.");
    }
  }
}

export async function settlePaths(tx:Tx,c:Context,b:Battle,ruling?:{actor:number;reason:string}){
  const due=arrivals(b);
  const logs:Entry[]=[];
  if(!due.length){ensure(!ruling);return logs;}
  const s=await site(tx,c,b.field);
  ensure(s);
  const plans=new Map<number,ReturnType<typeof carriedRoute>>();
  const eligible=due.filter(m=>{
    const a=actor(b,m.id);
    if(!a.at||!same(m.step.from,a.at))return false;
    try{
      plans.set(m.id,carriedRoute(s,b,a,[a.at,m.step.to]));
      measurePath(layout(s,b,a,false),[a.at,m.step.to],a.capacity.baseMovement,[]);
      return true;
    }catch{return false;}
  });
  // A passenger cannot land on a simultaneous claim, even if the holder's own cell is clear.
  const clear=eligible.filter(m=>!plans.get(m.id)?.some(p=>eligible.some(other=>
    other.id!==m.id&&(overlaps(p.box,other.box)||plans.get(other.id)?.some(q=>overlaps(p.box,q.box))))));
  const losers=new Set(due.filter(m=>!clear.includes(m)).map(m=>m.id));
  if(ruling){
    const previous=b.conflict;
    ensure(previous&&previous.tied.includes(ruling.actor));
    const win=clear.find(m=>m.id===ruling.actor);
    ensure(win);
    for(const id of previous.ids)losers.add(id);
    for(const m of clear)if(m!==win&&overlaps(m.box,win.box))losers.add(m.id);
    const left=clear.filter(m=>!losers.has(m.id)&&previous.tied.includes(m.id));
    const tied=left.filter(m=>left.some(p=>p!==m&&overlaps(p.box,m.box))).map(m=>m.id);
    b.conflict=tied.length?{...previous,ids:[...losers],tied}:undefined;
    logs.push({summary:"G.O.D. resolved a tied claim for "+actor(b,ruling.actor).name,actors:[ruling.actor],evidence:ruling});
  }else{
    const records=new Map<number,Awaited<ReturnType<typeof roll>>>();
    for(const m of competing(clear))records.set(m.id,await roll(tx,c,b,m.id,"Contested space"));
    const {rolls,tied,lost}=contest(clear,id=>records.get(id)!.resultTotal);
    for(const id of lost)losers.add(id);
    for(const m of clear)if(rolls[m.id])logs.push({personal:true,summary:actor(b,m.id).name+" rolled "+rolls[m.id]+" for the contested space.",
      actors:[m.id],evidence:{roll:records.get(m.id),to:m.step.to}});
    if(tied.length)b.conflict={ids:[...losers],tied,rolls};
  }
  if(b.conflict)return logs;
  let changed=false,npcs=false,environment=false;
  const players=(await roster(tx,c,c.scene)).filter(m=>!m.npc);
  // Finish every simultaneous landing before enumerating the affected
  // footprints. One activation can stop several paths but damages each once.
  for(const m of due){
    const walker=actor(b,m.id);
    if(!losers.has(m.id)&&walker.player){
      // The clock already spent this step. A warning ends the current
      // action on the last clear square, leaving later steps uncharged.
      const warning=await warnBeforeEntry(tx,c,s.scene,{id:m.id,owner:walker.player},s.field.map,
        m.step.from,m.step.to,undefined,b.encounter,walker);
      if(warning.checked)environment=true;
      if(warning.stop)losers.add(m.id);
    }
    const move=!losers.has(m.id);
    logs.push(land(b,m.work,move));
    if(move)for(const p of plans.get(m.id)??[])p.passenger.at=p.to;
  }
  const triggered=new Set<string>();
  for(const m of due){
    if(losers.has(m.id))continue;
    const passengers=plans.get(m.id)??[];
    for(const {passenger:a,from,to} of [{passenger:actor(b,m.id),from:m.step.from,to:m.step.to},...passengers]){
      const trip=await enterHazards(tx,c,s.scene,{id:a.id,owner:a.player??""},s.field.map,to,from,b,a,undefined,triggered);
      if(trip.changed){
        environment=true;
        logs.push({actors:[a.id],summary:"Entered an environmental effect.",private:true,evidence:{at:to,stop:trip.stop}});
        if(trip.stop&&m.work.route){
          if(b.engine.pendingActions.some(p=>p.id===m.work.id&&p.status==="active"))b.engine=endPendingInitiativeAction(b.engine,m.work.id);
          m.work.route.through=m.work.route.steps.length;
        }
      }
      if(a.player){
        const p=s.table.locations[a.id];
        ensure(p&&p.owner===a.player&&p.map===s.field.map&&same(p,from));
        arrive(s.table,p,to,s.pin.revision,s.area.width,s.wrap,players,s.vision);
        changed=true;
      }else{
        const t=s.scene.targets.find(t=>t.type==="person"&&(t.person?.npc===a.id||t.saved===a.id));
        if(t?.where){Object.assign(t.where,to);npcs=true;}
      }
    }
  }
  if(changed||npcs)await observe(tx,c,s.table,s.scene,s,players);
  if(changed)await store(tx,c,"scene",s.revision,s.table);
  if(npcs||environment)await save(tx,c,s.interactionsRevision,s.scene);
  return logs;
}
