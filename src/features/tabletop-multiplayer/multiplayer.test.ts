import { test } from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import { physicalMode, canCommit } from "./model";
import { envelope } from "@/features/tabletop-session/commands";
import { eventMatchesPlayerSubscription, rollAudience } from "@/features/tabletop-operations/tabletop-live-events";

test("Session default preserves physical play and player settings override it independently",()=>{
  assert.equal(physicalMode(),"allow");
  for(const mode of ["allow","confirm","website"] as const){
    assert.equal(physicalMode(mode,"inherit"),mode);
    for(const override of ["allow","confirm","website"] as const)assert.equal(physicalMode(mode,override),override);
  }
});
test("an older play intent can never cross a pause and resume",()=>{
  for(let i=0;i<30;i+=2){
    assert.ok(canCommit(false,i,i));
    assert.ok(!canCommit(true,i+1,i+1));
    assert.ok(!canCommit(false,i+2,i));
    assert.ok(!canCommit(false,i+2,i+1));
  }
});
test("private results need an explicit confirmed selection without repeated viewers",()=>{
  const request={request:"e36f6a98-f996-4fa3-b8df-792a2cc1d05f",session:1,campaign:1,player:11};
  const action={kind:"result",roll:9,revision:0,confirmed:"yes"};
  for(const characters of [[3],[3,6],[]])assert.ok(envelope.safeParse({...request,action:{...action,characters}}).success);
  for(const characters of [[3,3],[-2],["7abc"]])assert.ok(!envelope.safeParse({...request,action:{...action,characters}}).success);
  assert.ok(!envelope.safeParse({...request,action:{...action,confirmed:"no"}}).success);
});
test("a table roll reaches an authorized peer while both private and secret rolls are silent",()=>{
  const context={campaignId:2,sessionId:3,sceneId:5,encounterId:null,category:"roll" as const};
  const peer={campaignId:2,characterId:7,encounterId:null};
  for(const visibility of ["table","private","god-only"] as const){
    const event={...context,...rollAudience({visibility,rollerCharacterId:5,targetCharacterId:7})};
    assert.equal(eventMatchesPlayerSubscription(event,peer),visibility==="table");
    assert.equal(eventMatchesPlayerSubscription(event,{...peer,campaignId:4}),false);
  }
});
test("browser invalidations contain no identifiers or secret event fields",()=>{
  const route=readFileSync("src/app/api/tabletop/live/route.ts","utf8");
  assert.match(route,/send\("invalidation", \{\}\)/);
  assert.doesNotMatch(route,/send\("invalidation", (?:event|batch)/);
  assert.match(route,/gt\(authSession.expiresAt, new Date\(\)\)/);
  assert.match(route,/batch.some\(current.accepts\)/);
  assert.match(route,/await closeClient\?\.\(\)/);
});
