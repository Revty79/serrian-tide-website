"use client";
import type { AtTable } from "@/features/tabletop-session/commands";
import { Task, when } from "@/features/tabletop-session/controls";
import { sheetParts, policyLabel, type Mode } from "./model";
import { useConnections, useLive } from "./connection";
import type { LiveData } from "./read";

function Setting({scope,setting}:{scope:AtTable;setting:{character?:number;name?:string;revision:number;mode:Mode}}){
  return <Task scope={scope} action={data=>({kind:"physical",character:setting.character,revision:setting.revision,mode:data.get("policy")})}
    submit={setting.character?"Save player setting":"Save Session setting"}>
    <label className="st-field">{setting.name??"Session default"}
      <select className="st-control" name="policy" defaultValue={setting.mode}>
        {(Object.keys(policyLabel) as Mode[]).filter(m=>setting.character || m!=="inherit").map(m=>
          <option key={m} value={m}>{policyLabel[m]}</option>)}
      </select>
    </label>
  </Task>;
}

export function LiveControls({scope}:{scope:AtTable}){
  const live=useLive();
  const online=useConnections();
  if(!live?.host)return null;
  const {host,paused,stamp,people}=live;
  return <div className="stt-flow">
    <section><h3>Session controls</h3>
      <p>{paused?"Play is paused. Existing choices are preserved.":"Play is open."} Pausing stops new rolls, responses, visits, trades and live uses. You can still talk, read and manage access.</p>
      <Task scope={scope} guard={false} action={{kind:"pause",revision:stamp.revision,paused:!paused}} submit={paused?"Resume play":"Pause play"}/>
      {scope.scene&&<Task scope={scope} guard={false} action={{kind:"pause",target:"scene",revision:stamp.revision,paused:!host.limits.scenes.includes(scope.scene)}} submit={host.limits.scenes.includes(scope.scene)?"Resume this Scene":"Pause this Scene"}/>}
      {host.limits.characters.filter(id=>!people.some(p=>p.id===id)).map(id=><Task key={id} scope={scope} guard={false} action={{kind:"pause",target:"character",revision:stamp.revision,character:id,paused:false}} submit={"Release former participant "+id}/>)}
    </section>
    <section><h3>At the table</h3>
      <p>Connected means a table window is open. It doesn’t indicate readiness.</p>
      <ul className="ct-list">{people.map(p=><li key={p.id}>{p.name}<span>{online===null?"Checking connection":online.includes(p.id)?"Connected":"No open connection"}</span>
        <Task scope={scope} guard={false} action={{kind:"pause",target:"character",revision:stamp.revision,character:p.id,paused:!host.limits.characters.includes(p.id)}}
          submit={(host.limits.characters.includes(p.id)?"Resume ":"Pause ")+p.name}/></li>)}</ul>
      {host.present.length>0 && host.scenes.length>0 && <Task scope={scope} disabled={paused} submit="Transfer participant"
        action={data=>({kind:"transfer",character:data.get("person"),destination:data.get("destination"),confirmed:data.get("confirmed")})}>
        <label className="st-field">From this Scene<select name="person" className="st-control">{host.present.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="st-field">Destination<select name="destination" className="st-control">{host.scenes.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
        <label><input name="confirmed" type="checkbox" required value="yes"/> Move this participant and keep my current view</label>
      </Task>}
    </section>
    <section><h3>Character sheets</h3>
      <p>{live.sheets.enabled?"Players may choose which details to share. Turning this off ends every share.":"Players’ sheets are private. Allow sharing so each Player can choose who sees their details."}</p>
      <Task scope={scope} guard={false} action={{kind:"sheetPolicy",revision:live.sheets.policy,enabled:!live.sheets.enabled}}
        submit={live.sheets.enabled?"Turn off sheet sharing":"Allow sheet sharing"}/>
    </section>
    <section><h3>Physical rolls</h3>
      <Setting scope={scope} setting={host.base} key={host.base.revision}/>
      <details><summary>Individual permissions</summary>{host.personal.map(item=>
        <Setting scope={scope} key={item.character+"-"+item.revision} setting={item}/>)}</details>
    </section>
    <Pending scope={scope}/>
    <details><summary>Recent private result sharing</summary><ul>{host.history.map((h,i)=>
      <li key={i}>Roll #{h.roll} · {h.names.join(", ")||"Withdrawn"} · {when(h.at)}</li>)}</ul></details>
  </div>;
}

function Pending({scope}:{scope:AtTable}){
  const live=useLive();
  if(!live)return null;
  return <section><h3>Physical entries</h3>
    {!live.pending.length && <p>No entries waiting for confirmation.</p>}
    {live.pending.map(p=><article key={p.key}>
      <strong>{p.name} · {p.value} · {p.declined?"Declined":"Awaiting confirmation"}</strong>
      <p>{p.label || (p.kind==="called"?"Called Check":p.kind==="high"?"High / Low":"General roll")} · {when(p.at)}</p>
      {live.host && <div className="ct-actions">{[true,false].map(accept=>
        <Task key={String(accept)} disabled={live.paused} scope={scope} guard={false}
          action={{kind:"review",key:p.key,accept}} submit={accept?"Confirm result":"Decline entry"}/>)}</div>}
    </article>)}
  </section>;
}

export function SheetSharing({scope}:{scope:AtTable}){
  const live=useLive();
  if(!live?.sheets.enabled||!scope.player)return null;
  const {sheets,people}=live;
  const {revision,policy,review,parts,selected}=sheets;
  return <section className="stt-flow">
    <details><summary>Share my Character sheet · {selected.length?selected.length+" selected":"Private"}</summary>
      <p>Only the Players you choose see these live details. They cannot edit your sheet. Your notes stay private. Access ends when the Session closes.</p>
      <Task key={[policy,revision,review].join("-")} scope={scope} action={d=>({kind:"sheetAccess",revision,policy,review,
        characters:d.getAll("viewer"),parts:d.getAll("part"),confirmed:"yes"})} submit="Save sheet access">
        <fieldset className="stt-list"><legend>Who may see it?</legend>
          {people.filter(p=>p.id!==scope.player).map(p=><label key={p.id}><input type="checkbox" name="viewer" value={p.id}
            defaultChecked={selected.includes(p.id)}/>{p.name}</label>)}
        </fieldset>
        <fieldset className="stt-list"><legend>What can they see?</legend>
          {sheetParts.map(part=><label key={part}><input type="checkbox" name="part" value={part} defaultChecked={parts.includes(part)}/>{part}</label>)}
          <button className="st-button" type="button" onClick={e=>e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="part"]').forEach(b=>{if(!b.checked)b.click();})}>Select full sheet</button>
        </fieldset>
      </Task>
      {selected.length>0&&<Task scope={scope} guard={false} action={{kind:"sheetAccess",policy,revision,review,characters:[],parts:[],confirmed:"yes"}} submit="Stop sharing my sheet"/>}
    </details>
    {sheets.received.map(sheet=><details key={sheet.id}><summary>Shared with you · {sheet.name}</summary>
      {sheet.sections.map(s=><section key={s.title}><h3>{s.title}</h3>{s.lines.length?<ul>{s.lines.map((l,i)=><li key={i}>{l}</li>)}</ul>:<p>None recorded.</p>}</section>)}
    </details>)}
  </section>;
}

type Cards=NonNullable<LiveData>["cards"];
export function SharedResults({cards}:{cards:Cards}){
  const received=cards.filter(c=>!c.mine && !c.public);
  const publicRolls=cards.filter(c=>c.public).slice(0,30);
  return <>
    {received.length>0 && <section><h3>Results shared with you</h3>
      {received.map(card=><p key={card.id}><ResultText card={card}/></p>)}</section>}
    {publicRolls.length>0 && <section><h3>Other Players’ table rolls</h3>
      {publicRolls.map(card=><p key={card.id}><ResultText card={card}/></p>)}</section>}
  </>;
}
function ResultText({card}:{card:Cards[number]}){
  return <>{card.roller} · Roll #{card.id} · {card.method==="entered"?"Physical entry":"Website roll"} · {card.original}
    {card.corrections.map((v,i)=><span key={i}> → {v}</span>)}{card.voided?" · Voided":""} · {when(card.at)}</>;
}
export function PlayerResults({scope}:{scope:AtTable}){
  const live=useLive();
  if(!live)return null;
  const eligible=live.people.filter(p=>p.id!==scope.player);
  const mine=live.cards.filter(c=>c.mine);
  return <div className="stt-flow">
    {live.pending.length>0 && <Pending scope={scope}/>}
    <SharedResults cards={live.cards}/>
    {mine.length>0 && <section><h3>Share a private result</h3>
      <p>Only the percentile and its corrections are shared. Clear all selections to withdraw. You and the G.O.D. retain access.</p>
      {mine.map(card=><details key={card.id}>
        <summary><ResultText card={card}/> · {card.selected.length?"Shared":"Private"}</summary>
        <Task key={card.revision} scope={scope} submit="Update result access" action={d=>({kind:"result",roll:card.id,
          characters:d.getAll("viewer"),revision:card.revision,confirmed:"yes"})}>
          <fieldset className="stt-list"><legend>Who may see this result?</legend>
            {eligible.map(p=><label key={p.id}><input type="checkbox" name="viewer" value={p.id}
              defaultChecked={card.selected.includes(p.id)}/>{p.name}</label>)}
          </fieldset>
          <button type="button" className="st-button" onClick={e=>e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="viewer"]').forEach(i=>{if(!i.checked)i.click();})}>Select everyone here</button>
          <button type="button" className="st-button" onClick={e=>e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="viewer"]').forEach(i=>{if(i.checked)i.click();})}>Clear selection</button>
        </Task>
      </details>)}
    </section>}
  </div>;
}
