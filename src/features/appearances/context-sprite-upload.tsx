"use client";

import { useState } from "react";
import { ContextArtworkUpload, type ContextArtworkResult } from "@/features/worlds/context-artwork-upload";
import type { ArtworkPurpose } from "@/features/worlds/artwork-intake";
import { LibraryChooser } from "./sprite-library-chooser";
import type { ResolvedSpriteArtwork } from "./sprite-appearance";
import type { SpriteArtwork } from "./sprite-artwork";

type Part = Extract<SpriteArtwork, {kind:"layer"}>;

function downloadBodyGuide(body: ResolvedSpriteArtwork) {
  const { framePixels:size,columns,rows } = body.slicing;
  const canvas = document.createElement("canvas");
  canvas.width = columns*size;
  canvas.height = rows*size;
  const drawing=canvas.getContext("2d");
  if(!drawing)return;
  for (const {index,anchor} of body.frames) {
    const x=index%columns*size,y=Math.floor(index/columns)*size;
    drawing.strokeStyle="#8c8b8b";
    drawing.strokeRect(x+.5,y+.5,size-1,size-1);
    const ax=x+anchor[0]*size,ay=y+anchor[1]*size;
    drawing.strokeStyle="#be4c28";
    drawing.beginPath();
    drawing.moveTo(ax-4,ay);drawing.lineTo(ax+4,ay);drawing.moveTo(ax,ay-4);drawing.lineTo(ax,ay+4);
    drawing.stroke();
  }
  const link=document.createElement("a");
  link.download=`${body.name.replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"")}-frame-guide.png`;
  link.href=canvas.toDataURL("image/png");
  link.click();
}

export function BodyMatchedUpload({ actorId, body, family, component, equipment, allowOfficial, destination, onUploaded }: {
  actorId: string; body?: ResolvedSpriteArtwork; family?: string; component?: Part["component"]; equipment?: Part["equipment"];
  allowOfficial?: boolean; destination: string; onUploaded: (asset: ContextArtworkResult) => void | Promise<void>;
}) {
  const [chosen,setChosen] = useState<ResolvedSpriteArtwork>();
  const [browsing,setBrowsing] = useState(false);
  const selected = body ?? chosen;
  const action = equipment ? "Upload equipped artwork" : `Upload ${component?.replaceAll("-"," ") ?? "appearance part"}`;
  const purpose: ArtworkPurpose | undefined = selected && (equipment ? { kind:"equipment",body:selected,equipment } : component ? { kind:"part",body:selected,component } : undefined);
  return <div className="space-y-2">
    {!body && <div className="flex flex-wrap items-center gap-2">
      {chosen && <span className="text-sm">{chosen.name}</span>}
      <button type="button" className="st-button is-secondary" aria-expanded={browsing} onClick={()=>setBrowsing(value=>!value)}>{browsing ? "Close body choices" : chosen ? "Choose another body" : "Choose the body this artwork fits"}</button>
    </div>}
    {browsing && <LibraryChooser actorId={actorId} kind="body" family={family} filter={asset=>!equipment||!!asset.sprite.movementStandard}
      choose={asset=>{setChosen(asset);setBrowsing(false);}} />}
    {selected && <button type="button" className="st-button is-secondary" onClick={()=>downloadBodyGuide(selected)}>Download matching frame guide</button>}
    {purpose && <ContextArtworkUpload key={selected?.ref.assetId} actorId={actorId} action={action} purpose={purpose} destination={destination} allowOfficial={allowOfficial} onUploaded={onUploaded}/>}
  </div>;
}
