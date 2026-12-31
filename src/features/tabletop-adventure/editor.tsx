"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {BookOpen,LibraryBig} from "lucide-react";
import {CardPanel} from "@/components/cards";
import {adventureAction} from "./actions";
import type {Action,Answer,Guide,Library,Saved} from "./service";
import {empty,newKey,type Draft} from "./model";
import {Button,Field,Outline,Value} from "./outline";
import "./editor.css";

type Result<K extends Answer["kind"]>=Extract<Answer,{kind:K}>;
const href=(campaign:number,session?:number)=>"/convergence/god/prepare?campaign="+campaign+(session?"&session="+session:"");
const ref=({id,revision}:Saved|Library["library"][number])=>({id,revision});
const match=(title:string,term:string)=>title.toLowerCase().includes(term.trim().toLowerCase());

function Import({source,create,cancel}:{source:Result<"sources">;create:(title:string,keys:string[])=>void;cancel:()=>void}){
  const [term,find]=useState(""),[title,name]=useState(""),[keys,select]=useState<string[]>([]);
  const entries=source.entries;
  return <div className="stt-flow">
    <h3>Create from Prep</h3>
    <p>Choose only authored material. Include the parent Scene and any linked Encounter. Loose notes and shop plans go in the first chosen Scene.</p>
    <p>NPCs contribute names only. Checks and shops become private instructions. Only planned Encounters are eligible. No players, personal notes, notes from played Scenes, discoveries, purchases, balances, rolls or combat state are included.</p>
    <Field label="New adventure title" value={title} onChange={name}/>
    <Field label="Search preparation" value={term} onChange={find}/>
    <div className="ad-list">
      {entries.filter(p=>match(p.kind+" "+p.title,term)).map(p=><div className="stt-entry" key={p.key}>
        <label><input type="checkbox" checked={keys.includes(p.key)} onChange={e=>select(e.target.checked?[...keys,p.key]:keys.filter(k=>k!==p.key))}/> {p.kind} · {p.title}</label>
        <small>{p.map?"Link published map":p.card?.kind??"Copy"} {p.scene&&p.kind!=="Scene"? " · "+entries.find(s=>s.key==="scene"+p.scene)?.title:""}
          {p.encounter&&p.kind!=="Encounter"?" · "+entries.find(s=>s.key==="encounter"+p.encounter)?.title:""}</small>
        <details><summary>Preview fields</summary><p>{p.body}</p><p>{p.reference} {p.location} {p.notes} {p.type}</p>
          {p.card&&<><p>{p.card.instructions}</p><small>{p.card.image?"Includes artwork. ":""}{p.card.quantity} × {p.reference??p.card.kind}
            {p.card.kind==="reward"&&" · "+p.card.credits+" credits · "+p.card.experience+" XP · "+p.card.fame+" fame · "+p.card.quintessence+" Quintessence"}</small></>}
        </details>
      </div>)}
      {!entries.length&&<p>No reusable preparation in this selection. Add a Scene in Prepare or start a new adventure.</p>}
    </div>
    <div className="ad-row"><Button onClick={cancel}>Cancel</Button><Button primary disabled={!title.trim()||!keys.length} onClick={()=>create(title,keys)}>Copy selected ({keys.length})</Button></div>
  </div>;
}

function Instance({value,campaign,save,close}:{value:Guide;campaign:number;save:(facts:Guide["facts"])=>void;close:()=>void}){
  const [facts,set]=useState(value.facts);
  return <div className="stt-flow" data-table-draft={JSON.stringify(value.facts)!==JSON.stringify(facts)}>
    <div className="ad-row"><Button onClick={()=>{if(JSON.stringify(value.facts)===JSON.stringify(facts)||confirm("Discard unsaved facts?"))close()}}>Library</Button>
      <Link className="st-button is-primary" href={href(campaign,value.session)}>Open prepared Session</Link></div>
    <h3>{value.title} · Campaign copy</h3><small>Original plan from revision {value.revision}. Edit live preparation in the Session.</small>
    <h4>G.O.D. only · Current facts</h4>
    {facts.map((fact,i)=><Value key={fact.id} fact={fact} onChange={next=>set(facts.map((f,j)=>i===j?{...f,value:next}:f))}/>)}
    {facts.length?<Button onClick={()=>save(facts)}>Save Campaign facts</Button>:<p>No facts in this revision.</p>}
    {value.guide.scenes.map(s=><details key={s.id}>
      <summary>{s.title}{s.id===value.guide.start?" · opening":""}</summary>
      <p>{s.notes}</p>
      {s.map&&<p>In Maps, choose {s.map.label} · v{s.map.revision}. Verify the current publication before starting.</p>}
      {value.guide.cast.filter(x=>s.people.includes(x.id)).map(p=><p key={p.id}>{p.name} · {p.role} {value.manifest.matches?.[p.id]&&" — "+value.manifest.matches[p.id]}</p>)}
      {s.cards.filter(c=>c.kind==="check"||c.kind==="shop").map(c=><p key={c.id}>{c.title} · {c.body} {c.instructions} {value.manifest.matches?.[c.id]&&" — "+value.manifest.matches[c.id]}</p>)}
      <p>Suggested routes · {value.guide.scenes.filter(x=>s.routes.includes(x.id)).map(x=>x.title).join(", ")||"Choose freely"}</p>
      <Link className="st-button" href={href(campaign,value.session)+"&scene="+value.manifest.scenes[s.id]+"&workspace=scenes"}>Open Scene</Link>
    </details>)}
  </div>;
}

export function Adventures({campaign,session,active}:{campaign:number;session?:number;active:boolean}){
  const [library,setLibrary]=useState<Library>(),[saved,setSaved]=useState<Saved>(),[draft,setDraft]=useState<Draft>();
  const [term,find]=useState(""),[archived,showArchive]=useState(false),[title,setTitle]=useState("");
  const [source,setSource]=useState<Result<"sources">>(),[from,chooseSource]=useState(session);
  const [destination,choose]=useState(campaign),[preview,setPreview]=useState<Result<"review">["review"]>();
  const [publicText,previewPublic]=useState<Result<"player">["preview"]>(),[guide,setGuide]=useState<Guide>();
  const [links,link]=useState<Record<string,number>>({});
  const [request,setRequest]=useState(""),[again,replay]=useState(false),[created,setCreated]=useState<number>();
  const [busy,wait]=useState<Action["op"]>(),[error,warn]=useState(""),[notice,say]=useState("");
  const pending=useRef(false);
  const dirty=!!draft&&JSON.stringify(saved?.document)!==JSON.stringify(draft);
  useEffect(()=>{
    if(!active||library)return;
    let valid=true;
    void adventureAction({campaign,action:{op:"library"}}).then(r=>{
      if(!valid)return;
      if(r.kind==="library")setLibrary(r);else if(r.kind==="error")warn(r.message);
    }).catch(()=>{if(valid)warn("Unable to load the adventure library. Try again.")});
    return ()=>{valid=false};
  },[campaign,active,library]);

  function reset(){
    setPreview(undefined);previewPublic(undefined);setCreated(undefined);replay(false);link({});
  }
  function back(){
    if(dirty&&!confirm("Discard these unsaved edits and return to the library?"))return;
    setSaved(undefined);setDraft(undefined);setSource(undefined);setGuide(undefined);setTitle("");reset();
    say("");warn("");setLibrary(undefined);
  }
  async function run(action:Action,target=campaign){
    if(pending.current)return;
    pending.current=true;wait(action.op);warn("");say("");
    try{
      const r=await adventureAction({campaign:target,action});
      switch(r.kind){
        case "error":warn(r.message);break;
        case "open":setSaved(r.saved);setDraft(r.saved.document);setSource(undefined);reset();say("Saved · revision "+r.saved.revision);break;
        case "archive":back();break;
        case "library":setLibrary(r);break;
        case "sources":setSource(r);break;
        case "guide":setGuide(r.guide);break;
        case "facts":if(guide&&action.op==="facts")setGuide({...guide,version:r.version,facts:action.facts});say("Campaign facts saved.");break;
        case "review":reset();setRequest(newKey());setPreview(r.review);break;
        case "player":reset();previewPublic(r.preview);break;
        case "applied":setCreated(r.session);setPreview(undefined);say("Prepared. Nothing has started.");break;
      }
    }catch{warn("The server did not confirm this change. Check the library or retry. Your edits are still here.")}
    finally{pending.current=false;wait(undefined)}
  }
  function write(change:(d:Draft)=>void){
    if(!draft)return;
    const next=structuredClone(draft);change(next);setDraft(next);reset();say("");
  }
﻿  const list=library?.library.filter(l=>l.archived===archived&&match(l.title,term))??[];
  return <CardPanel className="ct-card ad-workspace">
    <div className="ad-bar" role="status">
      <span className="ct-kicker">Private · G.O.D.</span>
      <span>{busy?busy==="save"?"Saving…":"Working…":dirty?"Unsaved changes":notice}</span>
      {error&&<p role="alert">{error}</p>}
    </div>
    <fieldset disabled={!!busy} className="stt-flow">
    {!library?(error?<Button onClick={()=>run({op:"library"})}>Retry</Button>:<p>Opening adventures…</p>):
      guide?<Instance value={guide} campaign={campaign} close={back} save={facts=>run({op:"facts",session:guide.session,version:guide.version,facts})}/>:
      source?<Import source={source} cancel={back} create={(title,select)=>run({op:"import",session:from,proof:source.proof,title,select})}/>:
      draft&&saved?<div className="stt-flow" data-table-draft={dirty}>
        <div className="ad-row">
          <Button onClick={back}><LibraryBig size={16}/> Library</Button>
          <h3>{draft.title||"Untitled"}</h3>
          <Button primary disabled={!dirty||!draft.title.trim()} onClick={()=>run({op:"save",existing:ref(saved),draft})}>Save draft</Button>
          <Button disabled={dirty} onClick={()=>run({op:"player",...ref(saved)})}>Preview as player</Button>
        </div>
        {error&&<div className="ad-row">
          <Button onClick={()=>{if(!dirty||confirm("Discard local changes and reopen the latest saved version?"))backToLatest()}}>Reopen latest</Button>
          {dirty&&<Button onClick={()=>run({op:"save",existing:ref(saved),copy:true,draft:{...draft,title:(draft.title.slice(0,140)+" (copy)")}})}>Save as separate copy</Button>}
        </div>}
        <div className="ad-row">
          <label className="st-field">Destination Campaign<select className="st-control" value={destination} onChange={e=>{choose(Number(e.target.value));reset()}}>
            {library.campaigns.map(x=><option key={x.id} value={x.id}>{x.name} · #{x.id}</option>)}</select></label>
          <Button disabled={dirty} onClick={()=>run({op:"review",...ref(saved)},destination)}>Use in Campaign</Button>
          <small>{dirty?"Save before previewing.":"Review before anything is added."}</small>
        </div>
        {publicText&&<section className="stt-entry"><h4>Player preview</h4><p>{publicText.description||"No introduction shared."}</p><p>{publicText.players}</p>
          <Button onClick={reset}>Close preview</Button></section>}
        {preview&&<section className="stt-flow stt-entry">
          <h3>Review · {preview.name} · revision {saved.revision}</h3>
          <p>Add one planned Session. Handouts start private. Cast, shop and check plans are prompts for the G.O.D. No characters will be moved or added.</p>
          {preview.changes.map((s,i)=><p key={i}>{s.opening?"Opening · ":""}{s.title} · {[...s.encounters,...s.materials].join(", ")||"No materials"}</p>)}
          {[...preview.roles,...preview.shops].map(row=>{
            const isShop=preview.shops.some(x=>x.id===row.id);
            const pick=isShop?preview.localShops:preview.localPeople;
            return <label key={row.id} className="st-field">{row.title} · {isShop?"Prepare a local shop":"Choose a local NPC"} (optional)
              <select className="st-control" value={links[row.id]??""} onChange={event=>{
                const next={...links};if(event.target.value)next[row.id]=Number(event.target.value);else delete next[row.id];link(next);
              }}><option value="">Choose later in play</option>
                {pick.map(x=><option key={x.id} value={x.id}>{x.name} · #{x.id}</option>)}
              </select>
              <small>{isShop?"Prepare the existing shop without opening it or changing its stock.":"Record the casting choice in your guide. This does not add anyone to the roster."}</small>
            </label>;
          })}
          {preview.deps.map((d,i)=><small key={i}>{d}</small>)}
          {preview.warnings.map((w,i)=><p key={i}>Note · {w}</p>)}
          {preview.blockers.map((b,i)=><p key={i} role="alert">Required · {b}</p>)}
          {!!preview.blockers.length&&<div className="ad-row"><Link className="st-button" href={href(destination)+"&workspace=maps"}>Review Maps</Link>
            <Link className="st-button" href="/heavens/campaigns">Review Campaigns</Link></div>}
          {preview.previous.map(p=><Link key={p.session} href={href(destination,p.session)}>Existing · {p.title} · revision {p.revision}</Link>)}
          {!!preview.previous.length&&<label><input type="checkbox" checked={again} onChange={e=>replay(e.target.checked)}/> Create a separate playthrough</label>}
          <div className="ad-row"><Button onClick={reset}>Cancel review</Button><Button primary disabled={!!preview.blockers.length||!!preview.previous.length&&!again}
            onClick={()=>run({op:"apply",...ref(saved),request,stamp:preview.stamp,links,again,confirm:true},destination)}>Confirm preparation</Button></div>
        </section>}
        {created&&<Link className="st-button is-primary" href={href(destination,created)}>Open prepared Session</Link>}
        <Outline key={saved.id} draft={draft} choices={library.choices} write={write}/>
      </div>:<>
        <div className="ad-grid">
          <section className="stt-entry stt-flow"><h3>New Adventure</h3><p>Start with a title. A map and a Session are optional.</p>
            <Field label="Adventure title" value={title} onChange={setTitle}/>
            <Button primary disabled={!title.trim()} onClick={()=>run({op:"save",draft:empty(title)})}>New Adventure</Button>
          </section>
          <section className="stt-entry stt-flow"><h3>Create from Prep</h3><p>Review and copy selected plans from this Campaign.</p>
            <label className="st-field">Source Session<select className="st-control" value={from??""} onChange={e=>chooseSource(Number(e.target.value)||undefined)}>
              <option value="">Campaign materials only</option>{library.sessions.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
            <Button onClick={()=>run({op:"sources",session:from})}>Create from Prep</Button>
          </section>
        </div>
        {!!library.instances.length&&<section className="stt-flow"><h3>In this Campaign</h3>
          {library.instances.map(p=><div className="ad-row" key={p.session}><b>{p.title}</b><small>Session #{p.session} · revision {p.revision}</small>
            <Button onClick={()=>run({op:"guide",session:p.session})}>Review facts &amp; routes</Button></div>)}</section>}
        <div className="ad-row"><h3>My adventures</h3><input aria-label="Search adventures" type="search" className="st-control" placeholder="Search by title" value={term} onChange={e=>find(e.target.value)}/>
          <label><input type="checkbox" checked={archived} onChange={e=>showArchive(e.target.checked)}/> Archived</label></div>
        {!list.length&&<p>{term?"No matching titles. Try another search.":archived?"No archived adventures.":"Save your first draft above to start your library."}</p>}
        {list.map(item=><div className="ad-row stt-entry" key={item.id}>
          <BookOpen size={18}/><b>{item.title}</b><small>{item.count} Scenes · revision {item.revision}</small>
          {!archived&&<><Button primary onClick={()=>run({op:"open",...ref(item)})}>Open Draft</Button>
            <Button onClick={()=>run({op:"duplicate",...ref(item),title:item.title.slice(0,140)+" (copy)"})}>Duplicate</Button></>}
          <Button onClick={()=>{if(archived||confirm("Archive "+item.title+"? Existing Campaign copies stay playable."))run({op:"archive",...ref(item),archived:!archived})}}>
            {archived?"Restore":"Archive"}</Button>
        </div>)}
      </>}
    </fieldset>
  </CardPanel>;
  async function backToLatest(){
    if(!saved)return;
    const result=await adventureAction({campaign,action:{op:"library"}});
    if(result.kind!=="library"){warn("Unable to refresh this library.");return}
    const latest=result.library.find(x=>x.id===saved.id&&!x.archived);
    if(latest)await run({op:"open",...ref(latest)});else warn("This adventure is unavailable or archived. Your local edits are still here.");
  }
}
