import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { bookmarkLabel, categories, command, envelope } from "./commands";

const valid = (action: unknown) => envelope.safeParse({request:randomUUID(),campaign:12,action}).success;
test("Quick Start needs confirmation but no map, title, Encounter or party",()=>{
  assert.equal(valid({kind:"quick"}),false);
  const parsed=command.parse({kind:"quick",confirmed:"yes",status:"active",actor:"untrusted"});
  assert.deepEqual(parsed,{kind:"quick",confirmed:"yes",title:"",body:"",characters:[]});
  assert.equal(valid({...parsed,characters:[8,"8"]}),false);
  assert.equal(valid({...parsed,characters:[true]}),false);
  assert.equal(valid({...parsed,characters:["1","2"]}),true);
  assert.equal(valid({kind:"start",opening:null,confirmed:"yes"}),false);
});
test("identity, parent identifiers and revisions are bounded",()=>{
  const action={kind:"invitation",invite:2,revision:1,answer:"accept"};
  for(const id of [0,-1,1.2,2147483648,true,null,"1e1","01"," "]) {
    assert.equal(valid({...action,revision:id}),false);
    assert.equal(envelope.safeParse({campaign:1,request:randomUUID(),session:id,action}).success,false);
  }
  assert.equal(envelope.safeParse({campaign:1,request:"retry",action}).success,false);
  for(const answer of ["accept","decline","revoke","resend"])assert.ok(valid({...action,answer}));
});
test("audiences must be distinct and explicitly confirmed, including withdrawal",()=>{
  const a={kind:"share",handout:12,revision:3,characters:[]};
  assert.ok(!valid(a));
  assert.ok(valid({...a,confirmed:"yes"}));
  assert.ok(!valid({...a,confirmed:"yes",characters:[7,7]}));
  assert.ok(!valid({...a,confirmed:"yes",characters:Array.from({length:301},(_,i)=>i+1)}));
  assert.ok(!valid({kind:"material",type:"handout",title:" ",body:"x"}));
  assert.ok(!valid({kind:"material",type:"group",title:"Patrol",quantity:101}));
});
test("Chronicle corrections require a recipient, reason and affirmative decision",()=>{
  const a={kind:"award",character:5,reason:"Missed objective",experience:5,confirmed:"yes"};
  assert.ok(valid(a));
  for(const patch of [{character:null},{confirmed:"no"},{reason:" "},{experience:-1},{experience:0.5},{fame:true},{quintessence:2147483648}]){
    assert.ok(!valid({...a,...patch}));
  }
});
test("only supported moment categories and reference keys are accepted",()=>{
  for(const category of categories){
    const a={kind:"moment",category,body:"",caption:"Firelight",anchor:"scene-end:17"};
    assert.ok(valid(a));
    assert.ok(!valid({...a,anchor:"https://example.invalid/17"}));
    assert.ok(!valid({...a,category:"Official Canon"}));
  }
  assert.equal(bookmarkLabel("Campaign canon"),"Campaign canon");
});
