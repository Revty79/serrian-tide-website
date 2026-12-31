import "server-only";
import {contact,known,canHandle} from "@/features/tabletop-environment/hazard-policy";
import {verbs as options} from "@/features/tabletop-environment/hazard-model";
import {readGodCalledCheckWorkspaceInTransaction} from "@/features/tabletop-operations/called-check-service";
import {sql} from "drizzle-orm";
import {markets} from "./market";
import {rows,type Context,type Tx} from "@/features/tabletop-session/authority";
import {index,type Pin,type Spot} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import {type Source} from "@/features/tabletop-map/source";
import {people,portrait} from "./people";
import {shared} from "@/features/tabletop-session/materials";
import {access} from "./records";
import {catalog,pack} from "./inventory";
import {reaches,playerTarget} from "./access";
import {canSee,cells,includes,needsReview,type Audience,type Scene} from "./model";

type Field={source:Source;pin:Pin;area:Terrain;current:Set<number>;pos?:Spot};
export async function activity(tx:Tx,c:Context,data:Scene,who?:Audience,field?:Field){
  const control=await access(tx,c);
  const map=field?.pin.data.map;
  const targets=data.targets.filter(t=>t.where?.map===map);
  const bag=who&&field?await pack(tx,who.id):undefined;
  const hands=who&&targets.some(t=>t.person?.handout&&canSee(t,who))?await shared(tx,{...c,user:who.owner,player:who.id}):[];
  const available=who&&targets.some(t=>t.merchant)?await rows<{id:number}>(tx,sql`select id from shop where
    campaign_id=${c.campaign} and archived_at is null and storefront_state='open'`):[];
  const markers=who?targets.filter(t=>canSee(t,who)&&(!field||cells(t).some(p=>field.current.has(index(p,field.area.width)))))
    .map(t=>{
      const near=(!field||t.where?.pin===field.pin.revision)&&reaches(t,who,field?.pos,field?.area,field?.current);
      const state=near?t.talks?.find(s=>includes([s.actor],who)):undefined;
      const handout=state?hands.find(h=>h.id===t.person?.handout):undefined;
      const talk=state?{reply:state.reply,last:state.last,manual:state.manual,handout:handout?.title,
        choices:state.manual?[]:t.person?.choices.map(choice=>choice.prompt)??[]}:undefined;
      const view=playerTarget(t,who,near,!!bag?.choices.some(i=>i.item===t.key));
      if(!available.some(s=>s.id===t.merchant?.id))view.actions=view.actions.filter(a=>a!=="Trade");
      return {talk,role:t.person?.role,portrait:portrait(t),...view,review:needsReview(t,control.mode)};
    }):[];
  const own=who&&data.requests.find(r=>includes([r.actor],who));
  const pending=own?{action:own.intent.action,check:!!own.check}:undefined;
  const reply=who&&data.replies?.find(r=>includes([r.actor],who))?.note;
  const paths=!who&&data.requests.length&&c.session?
    (await readGodCalledCheckWorkspaceInTransaction(tx,c.session,c.user)).skillPaths.filter(path=>path.valid):[];
  const active=[];
  if(!who)for(const t of targets){
    const inventory=t.person?.npc&&(t.take||t.lots.length)?await pack(tx,t.person.npc):undefined;
    active.push({...t,portrait:portrait(t),inventory});
  }
  const manager=who?undefined:{control,events:(data.events??[]).map(event=>({...event,source:data.hazards?.find(h=>h.id===event.hazard)})),targets:active,markets:await markets(tx,c,data),people:await people(tx,c,field),requests:data.requests.map(r=>({id:r.id,manual:r.manual,character:r.actor.id,action:r.intent.action,
    name:r.drop?"On the ground":data.targets.find(t=>t.id===r.intent.id)?.name??"Removed object",check:r.check,amount:r.intent.amount??r.intent.cargo?.amount})),
    paths,catalog:await catalog(tx,c),edges:field?.pin.data.edges.map(e=>({id:e.id,label:e.label,...e.from}))??[]};
  const clues=who?data.secrets?.filter(s=>s.attempts.some(a=>a.status==="Found"&&includes([a.actor],who))).map(s=>s.clue):undefined;
  const secrets=!who?data.secrets?.filter(s=>s.field?.map===map):undefined;
  const here=(data.hazards??[]).filter(h=>h.field?.map===map);
  const warnings=who&&field?here.flatMap(h=>{
    const at=h.field?.from;
    return at&&known(h,who)&&includes(h.marked??[],who)&&field.current.has(index(at,field.area.width))
      ?[{...at,id:h.id,name:h.publicName}]:[];
  }):[];
  const risks=who?here.filter(h=>known(h,who)&&contact(h,field?.pos,field?.area,field?.current)).map(h=>{
    const events=h.attempts.filter(e=>includes([e.actor],who));
    const examined=events.some(e=>e.verb==="Examine"&&e.status==="Allowed");
    return {id:h.id,version:h.version,marked:includes(h.marked??[],who),name:h.publicName,state:h.state,detail:examined?h.detail:undefined,
      blocked:h.blocked&&h.state==="Armed",safe:includes(h.bypassed,who),actions:options.filter(v=>canHandle(h,who,v)),
      decisions:events.map(e=>({verb:e.verb,status:e.status}))};
  }):[];
  const resume=who&&data.resume?.find(r=>includes([r.actor],who)&&r.map===map&&r.step===field?.pos?.step)?.to;
  return {resume,warnings,risks,hazards:who?undefined:here,clues:clues??[],secrets,markers,manager,bag,pending,reply,review:control.mode!=="automatic"};
}
export type Activity=Awaited<ReturnType<typeof activity>>;
