import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {emptyMap,mapChunk} from "@/features/map-rendering/map-document";
import type {Source} from "@/features/tabletop-map/source";
import {visual} from "@/features/tabletop-map/view";
import {capture,rememberTiles} from "./memory";

test("a later pin cannot publish a changed square under memory or reuse its previous proof",()=>{
  const layer=randomUUID();
  const document=emptyMap(layer,"local",8,8);
  const hash="a".repeat(64);
  document.chunks[layer+":0:0"]=hash;
  const body=(frame:number)=>mapChunk.parse({version:1,runs:[[0,4,{artwork:"starter",frame}]],mechanics:{}});
  const bodies={[hash]:body(8)};
  const model={format:"serrian-atlas-read",version:1,audience:"referee",worldId:randomUUID(),
    mapId:randomUUID(),revision:1,document,bodies} as const;
  const first:Source={document,bodies,hidden:new Set(),model};
  const both=new Set([0,1]);
  const memory=rememberTiles({frames:[],cells:{},last:{}},both,capture(first));
  assert.equal(memory.frames.length,1);
  const newer={...first,bodies:{[hash]:body(17)},model:{...model,revision:2}};
  const draw=(now:Set<number>)=>visual(newer,both,now,"scope",new URLSearchParams(),new Set(),memory);
  const known=draw(new Set([0]));
  assert.equal(known.publicView.layers[0].tiles[1]?.frame,8);
  assert.equal(known.publicView.layers[0].tiles[0]?.frame,17);
  assert.notEqual(known.digest,draw(both).digest);
  assert.equal(draw(both).publicView.layers[0].tiles[1]?.frame,17);
  const refreshed=rememberTiles(memory,both,capture(newer));
  assert.equal(refreshed.frames.length,1);
  assert.equal(refreshed.frames[0].layers[0][2].frame,17);
});
