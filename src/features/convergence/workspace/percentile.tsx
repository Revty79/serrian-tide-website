"use client";

import type { RollLedgerEntry } from "@/features/tabletop-operations/roll-runtime-service";
import { validateRollResult } from "@/features/tabletop-operations/percentile-resolution";
import { useId } from "react";
import type { Layout } from "./layout";

export type Receipt = Pick<RollLedgerEntry,"id"|"effectiveResultTotal"|"label"|"visibility"|"method"|"status"|"sessionId">;
export function percentileFaces(total:number) {
  validateRollResult(total);
  return [String(Math.floor(total%100/10)*10).padStart(2,"0"),String(total%10)];
}

function Face({ value, tens }: {value:string; tens?:boolean}) {
  const gradient = useId();
  return <figure>
    <svg viewBox="0 0 100 96" aria-hidden="true" className={tens ? "ct-blue" : "ct-gold"}>
      <defs><linearGradient id={gradient} x2="30%" y2="100%">
        <stop stopColor="currentColor"/><stop offset="1" stopColor="var(--st-page)"/>
      </linearGradient></defs>
      <path d="M50 3 88 30 97 56 50 93 3 56 12 30Z" stroke="currentColor" strokeWidth="2" fill={`url(#${gradient})`}/>
      <path d="M50 3 81 56 50 69 19 56Z" fill="var(--st-page)" opacity=".48"/>
      <path d="M50 3 81 56 50 69 19 56Z M3 56H19M81 56H97M50 69V93" fill="none" stroke="currentColor" strokeWidth="1.5"/>
      <text x="50" y="52" textAnchor="middle" fontSize="27" fontWeight="bold" fill="var(--st-text-strong)">{value}</text>
    </svg>
    <span className={tens ? "ct-solid ct-blue" : "ct-solid ct-gold"} aria-hidden="true">
      {Array.from({length:10},(_,index)=><i key={index} style={{
        transform: `rotateY(${index*36}deg) rotateZ(${index%2 ? 180 : 0}deg) rotateX(41.93deg)`,
        top: index%2 ? "100%" : 0,
      }}>{index===0 && <b>{value}</b>}</i>)}
    </span>
    <figcaption>{tens ? "Tens" : "Ones"}</figcaption>
  </figure>;
}

// Animation has no event handlers. The only input is a server ledger projection.
export function Percentile({ roll, motion }: {roll?:Receipt; motion:Layout["motion"]}) {
  const faces = roll ? percentileFaces(roll.effectiveResultTotal) : ["—","—"];
  return <div className="ct-dice" data-motion={roll ? motion : "Instant"} key={roll?.id}>
    <Face value={faces[0]} tens/><Face value={faces[1]}/>
    <div><strong>{roll ? String(roll.effectiveResultTotal).padStart(2,"0") : "—"}</strong>
      <small>{roll ? `#${roll.id} · ${roll.method === "entered" ? "Physical" : "Website"} · ${roll.visibility} · ${roll.status}` : "No recorded roll"}</small>
      {roll && <b>{roll.label}</b>}</div>
  </div>;
}

export function Recent({rolls, motion}: {rolls:readonly Receipt[]; motion:Layout["motion"]}) {
  return <><Percentile roll={rolls[0]} motion={motion}/>
    <ol className="ct-list">{rolls.map(r => <li key={r.id}><strong>{r.effectiveResultTotal}</strong><div>
      {r.label}<small>#{r.id} · {r.visibility} · {r.method} · {r.status}</small>
    </div></li>)}</ol></>;
}
