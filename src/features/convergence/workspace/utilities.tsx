"use client";

import { useState } from "react";
import type { Layout } from "./layout";

export function calculate(source:string) {
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*([+*/-])\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*$/.exec(source);
  if (!match) return "Enter two numbers with +, −, × or ÷ between them.";
  const a = Number(match[1]), b = Number(match[3]);
  const value = match[2] === "+" ? a+b : match[2] === "-" ? a-b : match[2] === "/" ? a/b : a*b;
  return Number.isFinite(value) ? String(value) : "This result is undefined or too large.";
}

export function Calculator() {
  const [expression, setExpression] = useState("");
  const [answer, setAnswer] = useState("");
  return <form onSubmit={e=>{e.preventDefault(); setAnswer(calculate(expression));}}>
    <label className="st-field">Calculation<input maxLength={80} className="st-control" value={expression}
      onChange={e=>setExpression(e.target.value.replaceAll("×","*").replaceAll("÷","/").replaceAll("−","-"))} placeholder="12 + 4"/></label>
    <div className="ct-actions">{["+","-","*","/"].map(op=><button key={op} type="button" className="st-button"
      onClick={()=>setExpression((expression || (Number.isFinite(Number(answer)) ? answer : ""))+op)}>{op}</button>)}
      <button className="st-button is-primary">Calculate</button>
      <button type="button" className="st-button" onClick={()=>{setExpression("");setAnswer("");}}>Clear</button>
    </div><output>{answer}</output>
  </form>;
}

export function Scratchpad() {
  const [value, change] = useState("");
  return <label className="st-field" data-table-draft={!!value}>Private scratchpad · kept in this tab until you leave
    <textarea className="st-control" rows={10} value={value} onChange={event=>change(event.target.value)}/>
  </label>;
}

export function Reference() {
  return <><h3>At the table</h3>
    <details open><summary>Reading percentile dice</summary>
      <p>Read the blue tens and gold ones together. Double-ott (00 and 0) means 100. A free roll records the number without deciding an outcome.</p></details>
    <details><summary>High / Low</summary><p>01–50 is Low and 51–100 is High. A 01 is a critical failure and 100 is a critical success. Refer critical interactions to the G.O.D.</p></details>
    <details><summary>Requests and checks</summary><p>Check the audience and method before answering. A request to use a source awaits review when the table calls for it. A request alone does not spend a resource.</p></details>
  </>;
}

export function Preferences({layout,tools,update,reset}:{
  layout: Layout; tools:{id:string;label:string}[]; update:(patch:Partial<Layout>)=>void; reset:()=>void;
}) {
  const ids = layout.shortcuts;
  function shift(id:string, offset:number) {
    const next = ids.filter(item=>item!==id);
    next.splice(ids.indexOf(id)+offset,0,id);
    update({shortcuts:next});
  }
  return <>
    <label className="st-field">Dice animation
      <select className="st-control" value={layout.motion} onChange={e=>update({motion:e.target.value as Layout["motion"]})}>
        <option>Instant</option><option>2D</option><option>3D</option>
      </select>
    </label>
    <p>Reduced motion always shows the result instantly.</p>
    <h3>Favorite tools</h3>
    <p>These shortcuts and window positions are remembered on this device for this role.</p>
    <ul className="ct-list">
      {[...tools].sort((a,b)=>(ids.includes(a.id)?ids.indexOf(a.id):Infinity)-(ids.includes(b.id)?ids.indexOf(b.id):Infinity))
        .map(({id,label})=><li key={id}>
          <label><input type="checkbox" checked={ids.includes(id)} onChange={event=>update({shortcuts:event.target.checked?[...ids,id]:ids.filter(item=>item!==id)})}/> {label}</label>
          {ids.includes(id) && <div className="ct-end">
            <button className="st-button" disabled={ids[0]===id} aria-label={`Move ${label} earlier`} onClick={()=>shift(id,-1)}>↑</button>
            <button className="st-button" disabled={ids.at(-1)===id} aria-label={`Move ${label} later`} onClick={()=>shift(id,1)}>↓</button>
          </div>}
        </li>)}
    </ul>
    <button className="st-button is-secondary" onClick={reset}>Reset layout</button>
  </>;
}
