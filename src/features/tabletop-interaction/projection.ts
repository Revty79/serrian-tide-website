import "server-only";
import {readGodCalledCheckWorkspaceInTransaction} from "@/features/tabletop-operations/called-check-service";
import type {Context,Tx} from "@/features/tabletop-session/authority";
import {index,type Pin,type Spot} from "@/features/tabletop-map/model";
import type {Terrain} from "@/features/tabletop-map/terrain";
import {access} from "./records";
import {catalog,pack} from "./inventory";
import {reaches,playerTarget} from "./access";
import {canSee,cells,includes,needsReview,type Audience,type Scene} from "./model";

type Field={pin:Pin;area:Terrain;current:Set<number>;pos?:Spot};
export async function activity(tx:Tx,c:Context,data:Scene,who?:Audience,field?:Field){
  const control=await access(tx,c);
  const map=field?.pin.data.map;
  const targets=data.targets.filter(t=>t.where?.map===map);
  const bag=who&&field?await pack(tx,who.id):undefined;
  const markers=who?targets.filter(t=>canSee(t,who)&&(!field||cells(t).some(p=>field.current.has(index(p,field.area.width)))))
    .map(t=>{
      const near=(!field||t.where?.pin===field.pin.revision)&&reaches(t,who,field?.pos,field?.area,field?.current);
      return {...playerTarget(t,who,near,!!bag?.choices.some(i=>i.item===t.key)),review:needsReview(t,control.mode)};
    }):[];
  const own=who&&data.requests.find(r=>includes([r.actor],who));
  const pending=own?{action:own.intent.action,check:!!own.check}:undefined;
  const reply=who&&data.replies?.find(r=>includes([r.actor],who))?.note;
  const paths=!who&&data.requests.length&&c.session?
    (await readGodCalledCheckWorkspaceInTransaction(tx,c.session,c.user)).skillPaths.filter(path=>path.valid):[];
  const manager=who?undefined:{control,targets,requests:data.requests.map(r=>({id:r.id,character:r.actor.id,action:r.intent.action,
    name:r.drop?"On the ground":data.targets.find(t=>t.id===r.intent.id)?.name??"Removed object",check:r.check,amount:r.intent.amount??r.intent.cargo?.amount})),
    paths,catalog:await catalog(tx,c),edges:field?.pin.data.edges.map(e=>({id:e.id,label:e.label,...e.from}))??[]};
  return {markers,manager,bag,pending,reply,review:control.mode==="review"};
}
export type Activity=Awaited<ReturnType<typeof activity>>;
