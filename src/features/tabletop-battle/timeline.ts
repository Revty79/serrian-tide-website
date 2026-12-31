import type {Battle,Entry} from "./state";
import type {Log} from "./records";

const obj=(o:unknown):Record<string,unknown>=>o!==null&&typeof o==="object"&&!Array.isArray(o)?o as Record<string,unknown>:{};
const list=(o:unknown)=>Array.isArray(o)?o.map(obj):[];
const numeric=(o:unknown):o is number=>typeof o==="number"&&Number.isFinite(o);
type Names=Map<number,string>;
function describe(e:Entry,names:Names,personal:boolean){
  const details=obj(e.evidence);
  const review=obj(details.review);
  const lines:string[]=[];
  if(numeric(details.before)&&numeric(details.after))lines.push("Initiative "+details.before+" → "+details.after);
  const cost=details.cost??review.cost;
  if(numeric(cost))lines.push("Cost · "+cost+" Initiative");
  if(numeric(details.projected))lines.push("After commitment · "+details.projected);
  if(numeric(details.remaining))lines.push("Remaining · "+details.remaining+" Initiative");
  if(numeric(review.targetNumber))lines.push("Check · "+review.targetNumber);
  for(const paid of list(review.resources)){
    if(numeric(paid.amount)&&typeof paid.name==="string")lines.push(paid.name+" · "+paid.amount);
  }
  if(personal)return lines;
  if(numeric(review.target)&&names.has(review.target))lines.push("Target · "+names.get(review.target));
  for(const mod of list(review.modifiers))if(numeric(mod.value))lines.push(String(mod.label??"Modifier")+" · "+mod.value);
  for(const roll of list(details.rolls))if(numeric(roll.result))lines.push(String(roll.label??"Roll")+" · "+roll.result);
  for(const r of list(details.result)){
    if(numeric(r.location))lines.push("Hit location · "+r.location);
    const target=numeric(r.target)&&names.get(r.target);
    const result=typeof r.summary==="string"?r.summary:String(r.kind??"Effect").replace(/[.-]/g," ")+" · "+r.status;
    lines.push((target?target+" · ":"")+result);
  }
  const reason=details.reason??obj(details.command).reason??obj(details.order).reason;
  if(typeof reason==="string"&&reason)lines.push("Reason · "+reason);
  return lines;
}

// Use the recorded participants and audience. Never infer historical
// visibility from who happens to be on the map when a log is opened.
export function entries(records:Log[],actors:Pick<Battle["actors"][number],"id"|"name">[],viewer?:number,owner?:string){
  const names=new Map(actors.map(a=>[a.id,a.name]));
  return records.flatMap(r=>r.events.flatMap(e=>{
    if(viewer&&e.receipt){
      if(!owner||!e.receipt.readers.some(p=>p.id===viewer&&p.owner===owner))return [];
      return [{round:r.round,point:r.point,summary:e.summary,labels:[],at:r.at,lines:[],
        by:undefined,detail:undefined,restricted:undefined}];
    }
    if(viewer&&(e.private||!e.actors.includes(viewer)||e.actors.some(id=>id!==viewer)))return [];
    const labels=e.actors.flatMap(id=>names.has(id)?[names.get(id)!]:[]);
    return [{round:r.round,point:r.point,summary:e.summary,labels,at:r.at,lines:describe(e,names,!!viewer),
      by:viewer?undefined:r.by,detail:viewer?undefined:e.evidence,restricted:viewer?undefined:e.private}];
  }));
}
export type Timeline=ReturnType<typeof entries>;

export function balances(b:Battle,prior:Battle["engine"]|undefined,events:Entry[]){
  if(!prior||b.responding||b.sealed.length)return;
  for(const p of b.engine.participants){
    const id=p.characterId;
    const before=prior.participants.find(q=>q.characterId===id)?.currentInitiative;
    const after=p.currentInitiative;
    if(before===undefined||before===after)continue;
    const row=events.find(e=>!e.private&&e.actors.length===1&&e.actors[0]===id);
    if(row&&(!row.evidence||typeof row.evidence==="object"&&!Array.isArray(row.evidence))){
      const data=obj(row.evidence);
      row.evidence={...data,before:data.before??before,after:data.after??after};
    }else{
      const name=b.actors.find(a=>a.id===id)?.name;
      if(name)events.push({actors:[id],summary:name+" · Initiative "+before+" → "+after,evidence:{before,after},personal:true});
    }
  }
}
