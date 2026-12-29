import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {emptyMap,mapChunk} from "@/features/map-rendering/map-document";
import {suggestEntry} from "./entry";
import type {Source} from "./source";
import type {Publication} from "./model";

function source(width:number,height:number,mechanics:unknown={}):Source{
  const layer=randomUUID();
  const document=emptyMap(layer,width>8192?"world":"local",width,height);
  const hash="a".repeat(64);
  document.chunks[layer+":0:0"]=hash;
  const bodies={[hash]:mapChunk.parse({version:1,runs:[],mechanics})};
  const model={format:"serrian-atlas-read",version:1,audience:"referee",worldId:randomUUID(),
    mapId:randomUUID(),revision:1,document,bodies} as const;
  return {document,bodies,hidden:new Set(),model};
}
test("A marked entrance wins over blank ground even on a large sparse World",()=>{
  const map=source(32768,16384,{"75":{passability:"open"}});
  assert.deepEqual(suggestEntry(map,[]),{entry:{x:11,y:2},floor:"marked",found:true});
});
test("An illustration can suggest unmarked ground and never places the entrance in a wall or hazard",()=>{
  const map=source(3,1,{"1":{wall:true},"0":{hazard:"crossing"}});
  assert.deepEqual(suggestEntry(map,[]),{entry:{x:2,y:0},floor:"open",found:true});
  assert.equal(suggestEntry(source(1,1,{"0":{door:"closed"}}),[]).found,false);
});
test("An approved entrance keeps its walking rules when reviewing a newer save",()=>{
  const map=source(5,5);
  const prior:Publication={approval:"owner",world:map.model.worldId,map:map.model.mapId,entry:{x:0,y:0},
    revision:1,active:true,context:null,floor:"open",sight:6,label:"Town",camera:"follow",edges:[]};
  assert.deepEqual(suggestEntry(map,[],prior),{entry:prior.entry,floor:"open",found:true});
  assert.equal(suggestEntry(map,[],{...prior,floor:"marked"}).found,false);
});
