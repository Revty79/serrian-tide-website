"use client";

import { useState } from "react";
import { BodyMatchedUpload } from "@/features/appearances/context-sprite-upload";
import { spriteBodyFamilies } from "@/features/appearances/sprite-artwork-editor";
import { ContextArtworkUpload, type ContextArtworkResult } from "./context-artwork-upload";
import type { ArtworkPurpose } from "./artwork-intake";

const categories = [
  ["body","Character body"],["hair","Hairstyle"],["facial-hair","Facial hair"],["coloration","Skin, fur or scales"],
  ["clothing","Clothing"],["accessory","Accessory"],["gear","Equipped artwork"],["creature","Creature sprite"],
  ["preset","NPC preset"],["form","Alternate form"],["race","Race illustration"],["creature-image","Creature illustration"],
  ["character","Portrait"],["item","Inventory image"],["object","Map object"],["tiles","Map tilesheet"],
] as const;
type Category = typeof categories[number][0];

export function ArtworkLibraryIntake({actorId,official,appearanceOnly,disabled,onUploaded}:{
  actorId:string;official:boolean;appearanceOnly:boolean;disabled:boolean;onUploaded:(artwork:ContextArtworkResult)=>void|Promise<void>;
}){
  const [category,setCategory]=useState<Category>("body");
  const [family,setFamily]=useState("humanoid");
  const [presentation,setPresentation]=useState<"Masculine"|"Feminine"|undefined>();
  const body = ["body","creature","preset","form"].includes(category);
  const matching = category==="hair"||category==="facial-hair"||category==="coloration"||category==="clothing"||category==="accessory"||category==="gear";
  const purpose:ArtworkPurpose|undefined =
    category==="body" ? {kind:"body",family,presentation,locomotion:"walk"}
    : category==="creature"||category==="form"||category==="preset" ? {kind:category,family,locomotion:category==="preset"?"walk":"none"}
    : category==="object"||category==="tiles" ? {kind:"map",use:category,category:category==="object"?"Objects":"Terrain",family:"local"}
    : category==="race"||category==="character"||category==="item"||category==="creature-image" ? {kind:"portrait",subject:category==="creature-image"?"creature":category} : undefined;
  return <details className="rounded border border-[var(--st-border)] p-3">
    <summary className="font-semibold">Add artwork</summary>
    <div className="grid gap-2 py-2">
      <label>What are you adding? <select className="st-control" disabled={disabled} value={category} onChange={event=>setCategory(event.target.value as Category)}>
        {categories.filter(([key])=>!appearanceOnly||key!=="object"&&key!=="tiles").map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {body && <label>Body shape <select className="st-control" disabled={disabled} value={family} onChange={event=>setFamily(event.target.value)}>
        {Object.entries(spriteBodyFamilies).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>}
      {category==="body" && <label>Body type <select className="st-control" disabled={disabled} value={presentation??""} onChange={event=>setPresentation(event.target.value==="Masculine"||event.target.value==="Feminine"?event.target.value:undefined)}>
        <option value="">Any presentation</option><option>Masculine</option><option>Feminine</option>
      </select></label>}
      {matching && !disabled && <BodyMatchedUpload key={category} actorId={actorId}
        component={category==="gear"?undefined:category} equipment={category==="gear"?{slot:"main-hand",state:"wielded"}:undefined}
        destination="Artwork library" allowOfficial={official} onUploaded={onUploaded}/>}
      {purpose && <ContextArtworkUpload key={category} actorId={actorId} action="Upload artwork" destination="Artwork library"
        purpose={purpose} allowOfficial={official} disabled={disabled} onUploaded={onUploaded}/>}
    </div>
  </details>;
}
