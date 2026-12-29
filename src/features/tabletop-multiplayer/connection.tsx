"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { LiveData } from "./read";
import type { LiveStamp, LiveIntent } from "./model";

const Table=createContext<LiveData>(null);
const SharedPlayer=createContext<number|undefined>(undefined);
export const useSharedPlayer=()=>useContext(SharedPlayer);
const Connected=createContext<number[]|null>(null);
export function LiveProvider({live,campaign,character,children}:{character?:number;live:LiveData;campaign:number;children:ReactNode}){
  const [online,setOnline]=useState<number[]|null>(null);
  useEffect(()=>{
    function presence(e:Event){
      const {detail}=e as CustomEvent<{campaign:number;online:number[]|null}>;
      if(detail.campaign===campaign)setOnline(detail.online);
    }
    window.addEventListener("tabletop-presence",presence);
    return ()=>window.removeEventListener("tabletop-presence",presence);
  },[campaign]);
  return <Table.Provider value={live}><SharedPlayer.Provider value={character}><Connected.Provider value={online}>{children}</Connected.Provider></SharedPlayer.Provider></Table.Provider>;
}
export const useLive=()=>useContext(Table);
export const useConnections=()=>useContext(Connected);
export const useStamp=():LiveStamp=>useLive()?.stamp??{session:0,revision:0};

// Preserve the key on a transport error. A confirmed submission ends the
// attempt. Retrying the unchanged request cannot debit or roll twice.
export function useIntent(){
  const stamp=useStamp();
  const attempts=useRef(new Map<string,LiveIntent>());
  return async function send<A extends unknown[],T>(operation:string,run:(...params:[...A,LiveIntent])=>Promise<T>,...args:A){
    const body=JSON.stringify([stamp,operation,args]);
    const pending=attempts.current;
    const intent=pending.get(body)??{...stamp,key:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("")};
    pending.set(body,intent);
    const result=await run(...args,intent);
    if(pending.get(body)===intent)pending.delete(body);
    return result;
  };
}
