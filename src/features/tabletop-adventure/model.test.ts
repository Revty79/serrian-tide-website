import assert from "node:assert/strict";
import test from "node:test";
import {documentSchema,duplicate,empty,issues,newCard,newKey,newScene,playerPreview} from "./model";

function example(){
  const d=empty("Found in the fog"),a=newScene("A"),b=newScene("B");
  d.cast.push({id:newKey(),name:"Merchant",role:"secret"});d.facts.push({id:newKey(),name:"gone",value:false});
  for(const scene of [a,b])scene.people.push(d.cast[0].id);
  a.routes.push(b.id);b.routes.push(a.id);d.start=b.id;
  b.encounters.push({id:newKey(),title:"Bandits",type:"combat",notes:"secret",description:""});
  b.cards.push({...newCard("group","Scouts"),creature:4,encounter:b.encounters[0].id});
  d.scenes=[a,b];return d;
}
test("a title saves before a starting Scene is chosen",()=>{
  const d=documentSchema.parse(empty("Sea"));
  assert.deepEqual(issues(d).blockers,["Choose a starting Scene."]);
  d.scenes=[newScene("Opening")];d.start=d.scenes[0].id;assert.equal(issues(d).blockers.length,0);
});
test("reordering preserves loops and recurring people, duplication remaps all local identities",()=>{
  const d=example();d.scenes.reverse();const next=documentSchema.parse(duplicate(d,"Another"));
  assert.equal(issues(next).blockers.length,0);
  const [a,b]=next.scenes;
  assert.equal(a.id,next.start);assert.equal(a.routes[0],b.id);assert.equal(b.routes[0],a.id);
  assert.equal(a.people[0],b.people[0]);assert.equal(a.people[0],next.cast[0].id);
  assert.equal(a.cards[0].encounter,a.encounters[0].id);assert.equal(a.cards[0].creature,4);
  const old=JSON.stringify(d);
  for(const x of [...next.cast,...next.facts,...next.scenes,...a.cards,...a.encounters])assert(!old.includes(x.id));
});
test("refuse runtime fields, duplicate identities and foreign edges",()=>{
  const d=example();
  for(const field of ["owner","roll","inventory","playerId","activeHealth","stockChanges","receipts","dialogue"]){
    assert(!documentSchema.safeParse({...d,[field]:true}).success);
    const bad=structuredClone(d);Object.assign(bad.scenes[1].cards[0],{[field]:1});assert(!documentSchema.safeParse(bad).success);
  }
  d.scenes[0].routes=[newKey()];assert(!documentSchema.safeParse(d).success);
  d.scenes[0].routes=[];d.facts[0].id=d.cast[0].id;assert(!documentSchema.safeParse(d).success);
});
test("public preview has no private identifiers, routes or even a count",()=>{
  const d=example();d.description="Can you help?";d.players="Two players";
  assert.deepEqual(playerPreview(d),{description:"Can you help?",players:"Two players"});
});
test("invalid groups and incomplete handouts stay draft-only",()=>{
  const d=example();
  d.scenes[0].cards.push(newCard("handout","Letter"),newCard("reinforcement","Allies"),newCard("reward","Prize"));
  assert.equal(issues(documentSchema.parse(d)).blockers.length,4);
});
test("incomplete or ambiguous facts are refused",()=>{
  const d=example();d.facts.push({id:newKey(),name:" GONE ",value:1});
  assert(!documentSchema.safeParse(d).success);
  assert(!documentSchema.safeParse({...d,facts:[{id:newKey(),name:"Count",value:Infinity}]}).success);
});
