"use client";
import {useState} from "react";
import {publishSavedMap} from "./publish-action";

export function PublishTable({world,map,revision,disabled}:{world:string;map:string;revision:number;disabled:boolean}){
  const [busy,wait]=useState(false),[message,report]=useState("");
  return <><button className="st-button is-secondary" type="button" disabled={disabled||busy} onClick={async()=>{
    if(!window.confirm("Publish saved revision "+revision+" to Tabletop? Compatible Campaign World changes will go live for its existing audience. Check the public artwork first."))return;
    wait(true);
    try{report(await publishSavedMap(world,map,revision));}
    catch{report("No confirmation received. Check the Campaign before retrying.");}
    finally{wait(false);}
  }}>{busy?"Checking publication…":"Publish to Tabletop"}</button>{message&&<span role="status">{message}</span>}</>;
}
