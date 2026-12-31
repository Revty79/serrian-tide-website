"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { TabletopLiveRefresh } from "@/features/tabletop-operations/tabletop-live-refresh";
import { SharedResults } from "@/features/tabletop-multiplayer/panel";
import type { LiveData } from "@/features/tabletop-multiplayer/read";
import { Recent, type Receipt } from "./percentile";
import "./workspace.css";

// A fresh authorized page read, never a message or serialized copy from the opener.
export function Companion({campaign,character,rolls,title,shared,children}:{
  children?:ReactNode;
  shared?:NonNullable<LiveData>["cards"]; campaign:number; character?:number; rolls:readonly Receipt[]; title:string;
}) {
  const router = useRouter();
  const page=useRef<HTMLElement>(null);
  useEffect(()=>{
    const refresh = ()=>{if(navigator.onLine)router.refresh();};
    const timer = setInterval(refresh,30000);
    const clear=()=>{ if(page.current)page.current.hidden=true; };
    window.addEventListener("tabletop-access",clear);
    window.addEventListener("focus",refresh);
    window.addEventListener("pageshow",refresh);
    return ()=>{ window.removeEventListener("tabletop-access",clear); clearInterval(timer); window.removeEventListener("focus",refresh); window.removeEventListener("pageshow",refresh); };
  },[router]);
  return <main className="ct-frame ct-companion" ref={page}>
    <div className="ct-glass ct-pad">
      <span className="font-evanescent st-brand ct-mark">SERRIAN TIDE</span>
      <h1>{children?"Character sheet":"Roll history"} · {title}</h1>
      <TabletopLiveRefresh {...(character ? {mode:"player" as const,characterId:character,scope:"console" as const} :
        {mode:"god" as const,campaignId:campaign})} onStatus={status=>{if(status==="reconnecting"&&navigator.onLine) router.refresh();}}/>
      <p>{children?"Read only · Make changes at your main table.":"Read only · Roll from your main table."}</p>
      <button className="st-button" onClick={()=>router.refresh()}>{children?"Refresh sheet":"Refresh results"}</button>
      <button className="st-button" onClick={()=>window.close()}>Close window</button>
      {children??<Recent rolls={rolls} motion="Instant"/>}
      {shared && <SharedResults cards={shared}/>}
    </div>
  </main>;
}
