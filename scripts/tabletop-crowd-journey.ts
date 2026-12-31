import assert from "node:assert/strict";
import path from "node:path";
import {writeFile} from "node:fs/promises";
import type {Page} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {TableView} from "../src/features/tabletop-map/read";

type Board=Extract<TableView,{kind:"map"}>;

// Same physical town as the two-Character case. Start with the actual
// approved entrance placements and have two outward-facing Players walk.
export async function crowd(h:Harness,clients:Map<string,Page>,characters:Map<string,number>,god:Page,
  open:(p:Page,id:number)=>Promise<void>,get:(p:Page)=>Promise<Board>){
  const {out}=h;
  const player=clients.get("player")!;
  const all=[god,...clients.values()];
  const failures:string[]=[];
  const sessions=await Promise.all(all.map(p=>p.context().newCDPSession(p)));
  for(const session of sessions)await session.send("Performance.enable");
  let requests=0,traffic=0;
  for(const p of all){
    p.on("response",r=>{
      if(r.status()>=500)failures.push(new URL(r.url()).pathname);
      if(r.url().includes("resource=pose-"))requests++;
    });
  }
  for(const s of sessions){
    await s.send("Network.enable");
    s.on("Network.loadingFinished",e=>{traffic+=e.encodedDataLength;});
  }
  const measure=async()=>{
    const metrics=await Promise.all(sessions.map(s=>s.send("Performance.getMetrics")));
    const sum=(name:string)=>metrics.reduce((n,m)=>n+(m.metrics.find(row=>row.name===name)?.value??0),0);
    return {ms:Date.now(),requests,traffic,heap:sum("JSHeapUsedSize"),nodes:sum("Nodes"),listeners:sum("JSEventListeners"),tasks:sum("TaskDuration")};
  };
  assert.equal(all.length,12);
  const history=[];
  for(const [key,p] of clients){
    if(key!=="player")await open(p,characters.get(key)!);
    await p.locator(".tt-token[data-own=true][data-painted]").waitFor({timeout:45000});
    if(key==="extra-4")history.push(await measure());
  }
  await god.locator(".tt-token[data-painted]").nth(10).waitFor({timeout:60000});
  await god.screenshot({path:path.join(out,"crowd.png")});
  history.push(await measure());
  const token=(await get(player)).tokens;
  const orders=([...token].sort((a,b)=>a.x-b.x));
  const movers=[orders[0],orders[orders.length-1]].map((t,i)=>{
    const [key]=[...characters.entries()].find(([,id])=>id===t.id)!;
    return {p:clients.get(key)!,t,dx:i?1:-1};
  });
  assert.ok(movers[0].t.x<movers[1].t.x);
  const latencies:number[]=[];
  const requestBase=requests;
  for(let i=0;i<6;i++){
    await Promise.all(movers.map(async({p,t,dx})=>{
      const start=Date.now();
      await p.locator(".tt-viewport").press(((i%2)?-dx:dx)>0?"d":"a");
      await p.locator(".tt-map footer").filter({hasText:(t.x+(i%2?0:dx))+", "+t.y+" ·"}).waitFor({timeout:18000});
      latencies.push(Date.now()-start);
      await p.waitForTimeout(380);
    }));
    if(i%2)history.push(await measure());
  }
  const blocked=(await h.pool.query("select count(*)::int n from pg_stat_activity where datname=current_database() and wait_event_type='Lock'")).rows[0].n;
  const movementRequests=requests-requestBase;
  await Promise.all([...clients.values()].map(p=>p.getByRole("button",{name:"Narrative",exact:true}).first().click()));
  await Promise.all([...clients.values()].map(p=>p.locator(".tt-actors").waitFor({state:"detached"})));
  history.push(await measure());
  await Promise.all(sessions.map(s=>s.detach()));
  await writeFile(path.join(out,"crowd.json"),JSON.stringify({latencies,history,blocked,movementRequests,failures},null,2));
  assert.deepEqual(failures,[]);
  assert.equal(blocked,0);
  h.complete("G.O.D. observes eleven authenticated Players with synchronized movement and teardown");
}
