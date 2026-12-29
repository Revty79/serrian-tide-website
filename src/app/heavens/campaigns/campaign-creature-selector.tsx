"use client";
import {useEffect,useRef,useState} from "react";
import {SavedAppearance,SavedIllustration} from "@/features/appearances/appearance-panel";
import type {CreatureCatalog} from "@/features/campaigns/campaign-creature-service";
import {previewCampaignCreature} from "./actions";
import styles from "./campaign-race-selector.module.css";
import ui from "./campaign-creatures.module.css";

type Entry=CreatureCatalog["records"][number];
type Props={campaign:number|null;catalog:CreatureCatalog|null;selected:number[];change:(ids:number[])=>void;disabled?:boolean};

export function CampaignCreatures({campaign,catalog,selected,change,disabled}:Props){
  const [preview,inspect]=useState<Entry>();
  if(!catalog)return <p role="status">Update the website database to choose Creatures for this Campaign.</p>;
  const all=catalog.records,active=all.filter(c=>!c.archived);
  const chosen=new Set(selected),byId=new Map(all.map(c=>[c.id,c]));
  const included=all.filter(c=>chosen.has(c.id));
  const hidden=selected.filter(id=>!byId.has(id));
  const kept=all.filter(c=>!chosen.has(c.id)&&c.inUse);
  function update(entries:Entry[],add:boolean){
    const result=new Set(chosen);
    for(const c of entries)if(!add)result.delete(c.id);else if(!c.archived)result.add(c.id);
    change([...result]);
  }
  function toggle(entry:Entry){update([entry],!chosen.has(entry.id));}
  const common={chosen,byId,disabled,inspect,toggle,update};
  return <section className={ui.selector} aria-label="Creature availability">
    <h3>Which Creatures live in this Campaign?</h3>
    <p>Choose which Creatures you can add to NPCs and encounters. Select variants separately. You’ll place them during preparation or play.</p>
    <div className={ui.row}>
      <button type="button" className="st-button" disabled={disabled||active.every(c=>chosen.has(c.id))} onClick={()=>update(active,true)}>Select All ({active.length})</button>
      <button type="button" className="st-button" disabled={disabled||!selected.length} onClick={()=>change([])}>Deselect All</button>
      <small>These buttons ignore filters. Deselect All also clears unavailable entries.</small>
    </div>
    <p role="status"><strong>{selected.length} included</strong>{!selected.length&&" · You can save with no Creatures."}
      {kept.length>0&&<> · {kept.slice(0,3).map(c=>c.name).join(", ")}{kept.length>3?` and ${kept.length-3} more`:""} already in use. Existing NPCs, encounters and saved history stay in place. This prevents new additions.</>}</p>
    {hidden.length>0&&<p>{hidden.length} unavailable definitions are still on this list. Their private details are hidden.
      <button className="st-button" type="button" disabled={disabled} onClick={()=>change(included.map(c=>c.id))}>Remove unavailable entries</button></p>}
    <div className={ui.panels}>
      <List {...common} records={active} title="All Creatures"/>
      <List {...common} records={included} title="Campaign Creatures" restricted/>
    </div>
    {preview&&<Preview entry={preview} campaign={campaign} catalog={catalog} close={()=>inspect(undefined)}
      selected={chosen.has(preview.id)} disabled={disabled} toggle={()=>toggle(preview)}/>}
  </section>;
}

type Panel={records:Entry[];title:string;restricted?:boolean;chosen:Set<number>;byId:Map<number,Entry>;disabled?:boolean;
  inspect:(c:Entry)=>void;toggle:(c:Entry)=>void;update:(entries:Entry[],add:boolean)=>void};
function List({records,title,restricted,chosen,byId,disabled,inspect,toggle,update}:Panel){
  const [query,search]=useState(""),[family,group]=useState(""),[kind,filter]=useState("");
  const values=(key:"family"|"category")=>[...new Set([...records.map(c=>c[key]),key==="family"?family:kind].filter(Boolean))].sort();
  const matches=records.filter(c=>(!family||family===c.family)&&(!kind||kind===c.category)&&c.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className={styles.column} aria-label={title}>
    <header><h4>{title} <span className={styles.count}>{restricted?chosen.size:records.length}</span></h4></header>
    <label className="st-field">Search {title}<input className="st-control" type="search" placeholder="Find by name"
      value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}}/></label>
    <div className={ui.row}>
      <label className="st-field">Family<select className="st-control" value={family} onChange={e=>group(e.target.value)}>
        <option value="">All families</option>{values("family").map(v=><option key={v}>{v}</option>)}</select></label>
      <label className="st-field">Type<select className="st-control" value={kind} onChange={e=>filter(e.target.value)}>
        <option value="">All types</option>{values("category").map(v=><option key={v}>{v}</option>)}</select></label>
    </div>
    <div className={ui.row}>
      {!restricted&&<button className="st-button" type="button" disabled={disabled||matches.every(c=>chosen.has(c.id))} onClick={()=>update(matches,true)}>Add matches ({matches.length})</button>}
      <button className="st-button" type="button" disabled={disabled||!matches.some(c=>chosen.has(c.id))} onClick={()=>update(matches,false)}>Remove matches ({matches.filter(c=>chosen.has(c.id)).length})</button>
      {(query||kind||family)&&<button type="button" className="st-button" onClick={()=>{search("");filter("");group("");}}>Clear filters</button>}
    </div>
    {matches.length?<ul className={styles.list}>{matches.map(c=>{
      const parent=c.parentId?byId.get(c.parentId):null;
      return <li key={c.id} className={styles.row+(chosen.has(c.id)?" "+styles.selected:"")}>
        <label className={styles.check}><input type="checkbox" checked={chosen.has(c.id)} disabled={disabled}
          aria-label={(restricted?"Remove ":"Include ")+c.name} onChange={()=>toggle(c)}/></label>
        <div className={styles.identity}><strong>{c.name}</strong>
          <small>{[c.family,c.category,c.size,c.official?"Official":"Custom"].filter(Boolean).join(" · ")}</small>
          {parent&&<small>Variant of {parent.name}</small>}
          {c.inUse&&<small>In use</small>}
          {c.archived&&<small>Archived · existing records only</small>}
        </div>
        {!c.archived&&<button className="st-button" type="button" aria-label={"Preview "+c.name} onClick={()=>inspect(c)}>Preview</button>}
      </li>;
    })}</ul>:<p className={styles.empty}>{!records.length&&restricted?"No Creatures selected.":"No Creatures match these filters."}</p>}
  </section>;
}

function Preview({entry,catalog,campaign,close,toggle,disabled,selected}:{entry:Entry;catalog:CreatureCatalog;campaign:number|null;
  close:()=>void;toggle:()=>void;disabled?:boolean;selected:boolean}){
  const modal=useRef<HTMLDialogElement>(null);
  const [data,set]=useState<Awaited<ReturnType<typeof previewCampaignCreature>>|null>();
  useEffect(()=>{
    let active=true;
    modal.current?.showModal();
    previewCampaignCreature(campaign,entry.id).then(d=>{if(active)set(d);},()=>{if(active)set(null);});
    return ()=>{active=false;};
  },[campaign,entry.id]);
  const target={kind:"creature" as const,id:entry.id};
  const parent=catalog.records.find(c=>c.id===entry.parentId);
  const related=catalog.records.filter(c=>c.parentId===entry.id);
  return <dialog ref={modal} aria-label={"Preview "+entry.name} className={ui.preview} onClose={close}>
    <div className={ui.row}><h3>{entry.name}</h3><button className="st-button" type="button" onClick={()=>modal.current?.close()}>Close</button></div>
    <p>{[entry.family,entry.category,entry.size,entry.official?"Official":"Custom"].filter(Boolean).join(" · ")}</p>
    {parent&&<p>Variant of {parent.name}</p>}
    {data===undefined?<p role="status">Loading Creature…</p>:!data?<p role="alert">This Creature is unavailable. Refresh the catalog before adding it.</p>:<>
      <SavedAppearance actorId={catalog.actorId} subject={target} thumbnail fallback={<SavedIllustration actorId={catalog.actorId} subject={target}/>}/>
      <p>{data.description}</p>
      <p>{[data.hp!==null?"HP "+data.hp:"",data.challenge!==null?"Challenge rating "+data.challenge:"","Movement steps "+data.movement,"Magic steps "+data.magic,
        ...data.stats.filter(s=>s.value!==null).map(s=>s.name+" "+s.value)].filter(Boolean).join(" · ")}</p>
      {data.abilities.length>0&&<><h4>Abilities</h4>{data.abilities.map((a,i)=><p key={i}><strong>{a.name}</strong> {a.description}</p>)}</>}
      {data.forms.length>0&&<p><b>Forms</b> · {data.forms.map(f=>f.name).join(", ")}</p>}
      {(related.length>0||data.variants.length>0)&&<p><b>Variants</b> · {[...data.variants,...related].map(v=>v.name).join(", ")}</p>}
      <button type="button" disabled={disabled} className="st-button is-primary" onClick={toggle}>{selected?"Remove from Campaign":"Add to Campaign"}</button>
    </>}
  </dialog>;
}
