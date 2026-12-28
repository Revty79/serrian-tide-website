"use client";

import type { MapMechanics } from "@/features/map-rendering/map-mechanics";

const textFields = {
  classification: ["Environment or object type", 160],
  movementNotes: ["Movement restrictions", 500],
  cover: ["Cover", 160],
  hazard: ["Environmental hazard", 500],
  connection: ["Transition description", 300],
  interaction: ["Interaction description", 500],
} as const;

export function PixelMapMechanicsFields({value={}, onChange, label, cells=false}: {
  value?: MapMechanics;
  onChange: (value: MapMechanics) => void;
  label: string;
  cells?: boolean;
}) {
  const titleFor = (title: string) => cells ? "Cell " + title[0].toLowerCase() + title.slice(1) : title;
  function setField<K extends keyof MapMechanics>(key: K, entry: MapMechanics[K]) {
    const next = {...value};
    if (entry === undefined || entry === "") delete next[key];
    else next[key] = entry;
    onChange(next);
  }

  return <details className="my-3" aria-label={label}>
    <summary>{label}</summary>
    <p className="text-sm">{cells ? "Choose the properties to paint on cells." : "Record how this area or object can be used."} These properties are saved separately from artwork.</p>
    <label>{titleFor("Passability")}<select aria-label={titleFor("Passability")} className="st-control" value={value.passability??"unspecified"} onChange={event=>setField("passability",event.target.value as MapMechanics["passability"])}>
      <option value="unspecified">Unspecified</option><option value="open">Traversable</option><option value="blocked">Blocked</option>
    </select></label>
    <label>{titleFor("Door state")}<select aria-label={titleFor("Door state")} className="st-control" value={value.door??"unspecified"} onChange={event=>setField("door",event.target.value as MapMechanics["door"])}>
      <option value="unspecified">Unspecified</option><option value="open">Open</option><option value="closed">Closed</option>
    </select></label>
    {Object.entries({wall:"Wall or barrier",obstructsVisibility:"Blocks visibility",interactive:"Available for interaction"} as const).map(([key,title])=>{
      const field=key as "wall"|"obstructsVisibility"|"interactive";
      return <label key={field} className="block"><input type="checkbox" checked={!!value[field]} onChange={event=>setField(field,event.target.checked)}/> {titleFor(title)}</label>;
    })}
    {Object.entries(textFields).map(([key,[title,maxLength]])=>{
      const field=key as keyof typeof textFields;
      return <label key={field}>{titleFor(title)}<input className="st-control" maxLength={maxLength} value={value[field]??""} onChange={event=>setField(field,event.target.value)}/></label>;
    })}
  </details>;
}
