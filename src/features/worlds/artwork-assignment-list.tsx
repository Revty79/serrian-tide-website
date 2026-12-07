"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { artworkApi } from "./artwork-client";
import type { SpriteReference } from "@/features/appearances/sprite-appearance";

export function ArtworkAssignmentList({actorId,artwork}: {actorId:string;artwork:SpriteReference}) {
  const [open,setOpen]=useState(false);
  type Entry={kind:string;name:string;href?:string};
  const [load,setLoad]=useState<{entries?:Entry[];error?:string}>();
  const query=new URLSearchParams({
    collection:artwork.collectionId, collectionVersion:String(artwork.collectionVersion),
    asset:artwork.assetId, assetVersion:String(artwork.assetVersion),
  }).toString();
  useEffect(()=>{
    if(!open)return;
    let active=true;
    void artworkApi<Entry[]>(actorId,`/api/artwork/assignments?${query}`).then(
      entries=>{if(active)setLoad({entries});}, error=>{if(active)setLoad({error:error.message});});
    return()=>{active=false;};
  },[actorId,open,query]);
  return <details onToggle={event=>{setOpen(event.currentTarget.open);if(event.currentTarget.open)setLoad(undefined);}}>
    <summary>Where this artwork is used</summary>
    {!load?<p role="status">Checking assignments…</p>:load.error?<p role="alert">{load.error}</p>
      :load.entries?.length?<ul>{load.entries.map((entry,index)=><li key={index}>{entry.href?<Link href={entry.href}>{entry.kind} · {entry.name}</Link>:<>{entry.kind} · {entry.name}</>}</li>)}</ul>
        :<p>There are no saved assignments you can see for this version.</p>}
  </details>;
}
