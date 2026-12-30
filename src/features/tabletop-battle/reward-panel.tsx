"use client";
import {useCallback,useEffect,useState} from "react";
import {effective,type Settings} from "./policy";
import {Task,Prompt} from "@/features/tabletop-session/controls";
import type {AtTable} from "@/features/tabletop-session/commands";
import {allocateCreatureExperience,type CreatureExperienceMode} from "@/features/tabletop-operations/combat-xp";
import {reviewEnd} from "./actions";
import type {Order} from "./model";

type Report=Extract<Awaited<ReturnType<typeof reviewEnd>>,{kind:"review"}>;
type Award=Extract<Order,{op:"grant"}>["reward"];
type Props={settings:Settings;scope:AtTable;token:string;refresh:()=>void};
type Source={key:string;id:number;name:string;kind:Award["kind"];value?:number;credit?:number};

function AwardForm({settings,report,source,scope,token,refresh}:Props&{report:Report;source:Source}){
  const {kind,id}=source;
  const manual=effective(settings,["rewards"])==="manual";
  const [amount,change]=useState(manual&&kind==="creature"?"":source.value?.toString()??"");
  const [mode,choose]=useState<CreatureExperienceMode>("shared-split");
  const [credit,set]=useState(manual?0:source.credit??0);
  const [members,select]=useState<number[]>([]);
  const [fame,update]=useState("");
  const single=kind==="creature-kill-fame"||kind==="creature"&&mode==="killer-only";
  const ids=single&&credit?[credit]:single?[]:members;
  const common={recipientCharacterIds:ids,amountPerCharacter:Number(amount)};
  const reward:Award=kind==="encounter"?{kind,...common}:
    kind==="npc"?{kind,...common,defeatedParticipantId:id,famePerCharacter:Number(fame)}:
    kind==="creature-kill-fame"?{kind,defeatedParticipantId:id,killerCharacterId:credit}:
    {kind,defeatedParticipantId:id,credit:credit||undefined,value:Number(amount)!==source.value?Number(amount):undefined,mode,recipientCharacterIds:ids};
  let shares=ids.map(characterId=>({characterId,amount:kind==="creature-kill-fame"?0:Number(amount)}));
  let issue=ids.length?"":"Choose who receives this award.";
  if(!issue&&kind==="creature")try{
    shares=allocateCreatureExperience({value:Number(amount),mode,killerCharacterId:credit||null,recipientCharacterIds:ids});
  }catch(e){issue=e instanceof Error?e.message:"Check the recipients.";}
  const bonus=kind==="npc"?Number(fame):kind==="creature-kill-fame"?source.value:0;
  if(kind==="creature-kill-fame"&&bonus===undefined)return <p>The Creature needs a recorded Challenge Rating before Fame can be awarded.</p>;
  if(!issue&&!Number(amount)&&!bonus)issue="Enter XP or Fame before awarding.";
  return <Task scope={scope} submit="Confirm award" after={refresh} disabled={!!issue}
    action={f=>({kind:"battle",token,order:{op:"grant",reason:f.get("reason"),reward}})}>
    {kind==="creature"&&<>
      <label className="st-field">Distribution<select className="st-control" value={mode} onChange={e=>choose(e.target.value as CreatureExperienceMode)}>
        <option value="shared-split">Split XP</option><option value="full-to-each">Full XP to each</option><option value="killer-only">Credited Character only</option>
      </select></label>
      <small>{source.value===undefined?"Supply a value and explain it below.":"Recorded XP · "+source.value+". Explain any change below."}</small>
    </>}
    {kind!=="creature-kill-fame"&&<label className="st-field">{kind==="creature"?"Creature XP":"XP per recipient"}
      <input className="st-control" min={kind==="npc"?0:1} type="number" value={amount} onChange={e=>change(e.target.value)} required={kind!=="npc"}/></label>}
    {kind==="npc"&&<label className="st-field">Fame per recipient<input className="st-control" min="0" type="number" step="any" value={fame} onChange={e=>update(e.target.value)}/></label>}
    {(kind==="creature"||single)&&<label className="st-field">Credited Character
      <select aria-label="Credited Character" className="st-control" value={credit} onChange={e=>set(+e.target.value)}>
        <option value={0}>Choose if required</option>
        {report.recipients.filter(a=>a.player||kind==="creature").map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>}
    {!single&&<fieldset className="tb-roster"><legend>Recipients</legend>{report.recipients.map(a=><label key={a.id}>
      <input type="checkbox" checked={members.includes(a.id)}
        onChange={e=>select(e.target.checked?[...members,a.id]:members.filter(id=>id!==a.id))}/> {a.name}
    </label>)}</fieldset>}
    <div aria-live="polite">{issue||shares.map(s=><p key={s.characterId}>
      {report.recipients.find(a=>a.id===s.characterId)?.name} · {s.amount} XP · {bonus} Fame
    </p>)}</div>
    <Prompt name="reason" label="Reason for award" required limit={600}/>
    <small>Each source can be awarded once. Confirming updates the saved Characters.</small>
  </Task>;
}

export function Rewards(props:Props){
  const {scope,token,settings}=props;
  const rewardMode=effective(settings,["rewards"]);
  const lootMode=effective(settings,["loot"]);
  const [report,set]=useState<Report>();
  const [key,pick]=useState("");
  const [error,warn]=useState("");
  const [busy,wait]=useState(false);
  const {campaign,session,scene}=scope;
  const auto=rewardMode==="automatic"||lootMode==="automatic";
  const load=useCallback(async()=>{
    warn("");wait(true);
    try{
      const result=await reviewEnd({campaign,session,scene,token});
      if(result.kind==="error"){warn(result.message);return;}
      // Only prepare a review. The owner authorizes the exact award.
      if(rewardMode==="automatic"){
        const next=result.creatures.find(c=>c.value!==undefined&&!result.awarded.includes("creature:"+c.id));
        if(next)pick("creature:"+next.id);
      }
      set(result);
    }catch{warn("Reconnect to check the rewards.");}finally{wait(false);}
  },[campaign,session,scene,token,rewardMode]);
  useEffect(()=>{
    if(!auto)return;
    const timer=setTimeout(load,0);
    return ()=>clearTimeout(timer);
  },[load,auto]);
  if(auto&&!report&&!error)return <p role="status">Checking rewards and loot…</p>;
  if(!report)return <><button className="st-button" disabled={busy} onClick={load}>Review rewards and loot</button>
    {error&&<p role="alert">{error}</p>}</>;
  const sources:Source[]=[{kind:"encounter",key:"encounter",id:0,name:"Additional encounter XP"},
    ...report.creatures.map(c=>({...c,key:"creature:"+c.id,kind:"creature" as const,name:c.name+" · Creature XP"})),
    ...report.npcs.map(c=>({...c,key:"npc:"+c.id,kind:"npc" as const,name:c.name+" · NPC award"})),
    ...report.fame.map(c=>({...c,key:"creature-kill-fame:"+c.id,kind:"creature-kill-fame" as const,name:c.name+" · Defeat Fame"}))];
  const source=sources.find(s=>s.key===key);
  return <div className="tb-inspect">
    {report.warnings.map((w,i)=><p key={i}>{w}</p>)}
    {!!report.effects&&<p>Effects continuing in this Scene · {report.effects}</p>}
    <details open={lootMode==="automatic"}><summary>Loot in this Scene{lootMode==="manual"?"":" · "+report.loot.length}</summary>
      {report.loot.map(l=><div key={l.id}><strong>{l.name} · {l.visibility}</strong>
        <p>{l.contents.join(", ")} · {l.locked?"Locked":l.take?"Taking allowed":"Ask first"}</p></div>)}
      <small>Use the existing containers and Shops &amp; Loot after returning to exploration. Visibility, access and ownership still apply.</small>
    </details>
    {report.rewards.map(r=><p key={r.id}>{r.characterName} received {r.amount} XP.</p>)}
    {report.blockers.length?report.blockers.map((w,i)=><p key={i}>{w}</p>):<>
      <label className="st-field">Reward source<select className="st-control" value={key} onChange={e=>pick(e.target.value)}>
        <option value="">Choose an award</option>
        {sources.map(s=><option key={s.key} value={s.key} disabled={report.awarded.includes(s.key)}>
          {s.name}{report.awarded.includes(s.key)?" · Awarded":""}</option>)}
      </select></label>
      {source&&<AwardForm key={key} {...props} source={source} report={report}/>}
    </>}
  </div>;
}
