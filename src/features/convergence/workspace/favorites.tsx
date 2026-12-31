"use client";
import { useState, useSyncExternalStore } from "react";

export type Choice = { key:string; name:string; tool:string; group:string };
type Owner={account:string;character:number};
type Skill={id:number;name:string;points:number};
export const savedSkills=(skills:Skill[]):Choice[]=>skills.filter(s=>s.points>0).map(s=>({
  key:"skill:"+s.id,name:s.name,tool:"skills",group:"Skills"
}));

// Preferences have no mechanical meaning. Only save keys on this device.
// Both surfaces intersect them with their own freshly authorized options.
function listen(notify:()=>void) {
  window.addEventListener("storage",notify);
  window.addEventListener("character-favorites",notify);
  return ()=>{
    window.removeEventListener("storage",notify);
    window.removeEventListener("character-favorites",notify);
  };
}
const empty=()=>"[]";
export function selectedKeys(raw:string) {
  try{
    const values:unknown=JSON.parse(raw);
    if(Array.isArray(values))return new Set(values.filter((v):v is string=>typeof v==="string"&&v.length<=256));
  }catch { /* A malformed local preference cannot supply a new action. */ }
  return new Set<string>();
}

function useFavorites({account,character}:Owner) {
  const scope="serrian.character.actions.1."+encodeURIComponent(account)+"."+character;
  const read=()=>{try{return localStorage.getItem(scope)??"[]";}catch{return "[]";}};
  const chosen=selectedKeys(useSyncExternalStore(listen,read,empty));
  const [error,report]=useState("");
  function toggle(key:string){
    const next=selectedKeys(read());
    if(next.has(key))next.delete(key);else next.add(key);
    try{
      localStorage.setItem(scope,JSON.stringify([...next]));
      window.dispatchEvent(new Event("character-favorites"));
      report("");
    } catch { report("This browser could not save your favorites. Check site storage."); }
  }
  return {chosen,toggle,error};
}

function Preferences({options,owner}:{options:Choice[];owner:Owner}){
  const {chosen,toggle,error}=useFavorites(owner);
  const [filter,search]=useState("");
  const matches=options.filter(o=>(o.group+" "+o.name).toLowerCase().includes(filter.trim().toLowerCase()));
  return <>
    <p>Saved for this Character on this device. Open a favorite to review it before acting.</p>
    {options.length>6&&<label className="st-field">Find an action<input className="st-control" value={filter} onChange={e=>search(e.target.value)}/></label>}
    {error&&<p role="alert">{error}</p>}
    {!matches.length&&<p>{options.length?"No matching actions.":"Save a skill allocation to add it here."}</p>}
    <div style={{maxHeight:"40vh",overflow:"auto"}}>
      {[...new Set(matches.map(o=>o.group))].map(group=><fieldset key={group}>
        <legend>{group}</legend>
        {matches.filter(o=>o.group===group).map(o=><label key={o.key} style={{display:"flex",gap:8,alignItems:"center",minHeight:36}}>
          <input type="checkbox" checked={chosen.has(o.key)} onChange={()=>toggle(o.key)}/>{o.name}
        </label>)}
      </fieldset>)}
    </div>
  </>;
}

export function FrequentSkills({skills,...owner}:Owner&{skills:Skill[]}){
  return <details><summary>Frequently Used Skills</summary><Preferences owner={owner} options={savedSkills(skills)}/></details>;
}

export function Favorites({options,owner,open}:{options:Choice[];owner:Owner;open:(tool:string)=>void}){
  const {chosen}=useFavorites(owner);
  function visit(choice:Choice){
    open(choice.tool);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const source=document.getElementById("action-"+choice.key);
      source?.focus({preventScroll:true});
      source?.scrollIntoView({block:"nearest"});
    }));
  }
  return <>{options.filter(o=>chosen.has(o.key)).map(o=><button key={o.key} type="button" className="st-button"
    title={o.group+" · "+o.name} onClick={()=>visit(o)}>★ {o.name}</button>)}</>;
}

export function FavoriteOptions({options,owner}:{options:Choice[];owner:Owner}){
  return <><h3>Character favorites</h3><Preferences options={options} owner={owner}/></>;
}
