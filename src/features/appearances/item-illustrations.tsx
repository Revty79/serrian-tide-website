"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { itemIllustrations } from "./appearance-service";
import { libraryImage } from "./sprite-library-chooser";

type ItemIllustration = Awaited<ReturnType<typeof itemIllustrations>>[number];

export function useItemIllustrations(ids: readonly number[], campaignId?:number) {
  const [loaded,setLoaded]=useState<{key:string; images:ItemIllustration[]}>();
  const idKey = [...new Set(ids)].sort((a,b)=>a-b).join(",");
  const key = `${campaignId ?? "catalog"}:${idKey}`;
  useEffect(()=>{
    if(!idKey)return;
    const controller=new AbortController();
    const batch=idKey.split(",");
    const request=async (slice:string[])=>{
      const query=new URLSearchParams();
      if(campaignId)query.set("campaign",String(campaignId));
      for(const id of slice)query.append("item",id);
      const response=await fetch(`/api/artwork/item-images?${query}`,{signal:controller.signal,cache:"no-store"});
      return response.ok ? await response.json() as ItemIllustration[] : [];
    };
    const load=async()=>{
      const images:ItemIllustration[]=[];
      for(let start=0;start<batch.length;start+=48) {
        images.push(...await request(batch.slice(start,start+48)));
        if (controller.signal.aborted) return;
        setLoaded({key,images:[...images]});
      }
    };
    void load().catch(()=>{});
    return ()=>controller.abort();
  },[campaignId,idKey,key]);
  return new Map((loaded?.key===key?loaded.images:[]).map(image=>[image.id,image]));
}

export function ItemIllustrationImage({image}:{image?:ItemIllustration}) {
  return image ? <Image unoptimized width={image.width} height={image.height} src={libraryImage(image.ref)}
    className="mb-2 h-16 w-16 shrink-0 rounded object-contain" alt={image.name}/> : null;
}

export function CatalogItemIllustration({itemId}:{itemId:number}) {
  const images=useItemIllustrations([itemId]);
  return <ItemIllustrationImage image={images.get(itemId)}/>;
}
