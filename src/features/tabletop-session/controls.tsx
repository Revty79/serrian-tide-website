"use client";
import { useLive } from "@/features/tabletop-multiplayer/connection";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { actAtTable } from "./actions";
import type { AtTable, Result } from "./commands";
import type { Member } from "./authority";
import "./session.css";

export function newRequest(){
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  return Array.from(b,(x,i)=>([4,6,8,10].includes(i)?"-":"")+x.toString(16).padStart(2,"0")).join("");
}

export function Task({scope,action,children,submit,after,disabled,guard=true,reset=false}:{
  scope:AtTable; action:Record<string,unknown>|((data:FormData)=>Record<string,unknown>);
  children?:ReactNode;submit:string;after?:(result:Result)=>void;disabled?:boolean;guard?:boolean;reset?:boolean;
}){
  const router=useRouter();
  const live=useLive();
  const sent=useRef<{body:string;id:string}|null>(null);
  const running=useRef(false);
  const [pending,wait]=useState(false);
  const [dirty,change]=useState(false);
  const [result,report]=useState<{message:string;error?:boolean}>();
  return <form className="stt-form" data-table-draft={guard && dirty} onChange={()=>{change(true);report(undefined);}}
    onSubmit={async e=>{
      e.preventDefault();
      if(running.current || disabled)return;
      const form=e.currentTarget;
      if(typeof action!=="function" && (action.kind==="quick"||action.kind==="start") &&
        document.querySelector('[data-table-draft="true"]')){
        report({message:"Cancel this setup and save or discard your other edits before starting.",error:true});
        return;
      }
      const data=new FormData(form);
      const value=typeof action==="function"?action(data):action;
      const image=data.get("artwork");
      const file=image instanceof File && image.size?image:undefined;
      if(file && file.size>800000){report({message:"Choose an image under 800 KB.",error:true});return;}
      const body=JSON.stringify([scope,value,file && [file.name,file.size,file.lastModified]]);
      if(sent.current?.body!==body)sent.current={body,id:newRequest()};
      running.current=true; wait(true); report(undefined);
      try{
        const gated=["review","transfer","admit","atlas","interact","battle","environment","hazard"].includes(String(value.kind));
        const reply=await actAtTable({...scope,playRevision:gated?live?.stamp.revision:undefined,request:sent.current.id,action:value},file);
        report(reply);
        if(!reply.error){
          sent.current=null;
          if(reset)form.reset();
          change(false);
          if(after)after(reply);
          else router.refresh();
        }
      }catch{report({message:"No confirmation received. Retry unchanged to check this same request.",error:true});}
      finally{wait(false);running.current=false;}
    }}>
    <fieldset disabled={pending}>{children}<button className="st-button is-primary" type="submit" disabled={disabled || pending}>{pending?"Saving…":submit}</button></fieldset>
    {result && <p role={result.error?"alert":"status"}>{result.message}</p>}
  </form>;
}
export function Choices({members,checked=[],title="Participants"}:{members:Member[];checked?:number[];title?:string}){
  return <fieldset className="stt-list"><legend>{title}</legend>
    {members.map(p=><label key={p.id}><input type="checkbox" name="characters" value={p.id} defaultChecked={checked.includes(p.id)}/>
      <span>{p.name} · {p.npc?"NPC":p.account}</span></label>)}
    {!members.length && <p>No eligible Characters here yet.</p>}
  </fieldset>;
}
export function Prompt({label="Title",name="title",required=false,initial="",multi=false,limit=150}:{
  label?:string;name?:string;required?:boolean;initial?:string;multi?:boolean;limit?:number
}){
  const props={className:"st-control",required,name,defaultValue:initial,maxLength:limit};
  return <label className="st-field">{label}{multi?<textarea rows={3} {...props}/>:<input {...props}/>}</label>;
}
export function Amounts({credits=false}:{credits?:boolean}){
  return <div className="stt-grid">{[...credits?["credits"]:[],"experience","fame","quintessence"].map(k=><label className="st-field" key={k}>
    {k==="experience"?"XP":k[0].toUpperCase()+k.slice(1)}<input className="st-control" type="number" name={k} min={0} max={2147483647} step={1} defaultValue={0}/></label>)}</div>;
}
export function when(value:string){
  return new Date(value.replace(" ","T")+"Z").toISOString().slice(0,19).replace("T"," ")+" UTC";
}
