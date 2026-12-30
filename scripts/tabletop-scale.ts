import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type {Page,CDPSession} from "playwright-core";
import type {RestorationHarness as Harness} from "./atlas-convergence-journey";
import type {seedTable} from "./tabletop-multiplayer-journey";

const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const summary=(values:number[])=>{
  const ordered=[...values].sort((a,b)=>a-b);
  const at=(p:number)=>ordered[Math.ceil(p*ordered.length)-1];
  return {n:ordered.length,p50:at(.5),p95:at(.95),max:ordered.at(-1)};
};
const runtime=(pid:number)=>{
  assert.ok(Number.isSafeInteger(pid) && pid>0);
  if(process.platform!=="win32")return null;
  return JSON.parse(execFileSync("powershell.exe",["-NoProfile","-Command",
    "Get-Process -Id "+pid+" | Select-Object WorkingSet64,CPU | ConvertTo-Json -Compress"],{encoding:"utf8",windowsHide:true}));
};

export async function measureTables(h:Harness,t:Awaited<ReturnType<typeof seedTable>>,pid:number){
  assert.equal(h.production,true);
  const {out,base,fixture:f,pool,contexts}=h;
  const rows:unknown[]=[];
  const failures:string[]=[];
  const pages:Page[]=[];
  const sessions:CDPSession[]=[];
  let responseBytes=0,invalidations=0,cancelledFetches=0;
  const stats=async()=>(await pool.query(`select
    count(*) filter(where application_name like 'serrian-tide-live-sse%')::int as streams,
    count(*) filter(where application_name like '%chat-live-sse%')::int as chat,
    count(*) filter(where wait_event_type='Lock')::int as blocked,
    count(*)::int as connections from pg_stat_activity where datname=current_database()`)).rows[0];
  async function expectStreams(n:number){
    for(let i=0;i<80;i++){const current=await stats();if(current.streams===n)return current;await wait(200);}
    assert.equal((await stats()).streams,n);
  }
  const tab=(p:Page)=>p.locator('[data-tool="conversation"]');
  const status=(p:Page,kind="live")=>p.locator(".tabletop-live-status--"+kind).first().waitFor({timeout:45000});
  const show=async(key:string,url:string)=>{
    const p=await contexts.get(key)!.newPage();
    p.setDefaultTimeout(45000);
    pages.push(p);
    const session=await p.context().newCDPSession(p);
    sessions.push(session);
    await session.send("Network.enable");await session.send("Performance.enable");
    session.on("Network.loadingFinished",event=>{responseBytes+=event.encodedDataLength;});
    session.on("Network.eventSourceMessageReceived",event=>{
      if(event.eventName==="invalidation"){
        invalidations++;
        if(event.data!=="{}")failures.push("nonopaque event");
      }
    });
    p.on("requestfailed",request=>{
      if(request.method()==="POST" && request.failure()?.errorText==="net::ERR_ABORTED")cancelledFetches++;
    });
    if(key==="god")p.on("request",r=>{
      if(r.method()==="POST" && r.headers()["next-action"])console.log("Owner action",r.postData()?.match(/(?:Tide|Offline) signal [0-9 /]+/)?.[0]??"other");
    });
    p.on("response",response=>{if(response.status()>=400)failures.push(response.status()+" "+new URL(response.url()).pathname);});
    await p.goto(url,{timeout:75000});
    await status(p);
    await tab(p).getByRole("textbox",{name:"Message to Scene",exact:true}).waitFor();
    return p;
  };
  const accounts=[...t.characters];
  const overview=base+"/convergence/god/run-active?campaign="+f.campaignId+"&session="+t.session+"&scene="+t.first+"&workspace=conversation";
  const utter=async(god:Page,line:string)=>{
    const box=tab(god);
    await box.getByRole("textbox",{name:"Message to Scene",exact:true}).fill(line);
    const button=box.getByRole("button",{name:"Send to Scene",exact:true});
    await button.focus();
    assert.equal(await box.getByRole("textbox",{name:"Message to Scene",exact:true}).inputValue(),line);
    // Next can cancel the remainder of a streamed response after the server
    // action has returned. Require HTTP success, a fresh visible confirmation,
    // exactly one committed row and display on every authorized client.
    const sent=box.getByText("Sent to the current Scene.",{exact:true});
    await sent.waitFor({state:"hidden"});
    const start=Date.now();
    const ack=Promise.all([
      god.waitForResponse(r=>r.request().method()==="POST" && !!r.request().headers()["next-action"] && !!r.request().postData()?.includes(line)),
      sent.waitFor({state:"visible"}),button.press("Enter"),
    ]).then(async ([response])=>{
      const ms=Date.now()-start;
      assert.ok(response.ok());
      assert.equal((await pool.query("select 1 from session_chat_message where session_id=$1 and content=$2",[t.session,line])).rowCount,1);
      console.log("Acknowledged",line,ms);
      return ms;
    });
    return {start,ack};
  };
  const observe=async(p:Page,line:string,start:number)=>{
    const view=tab(p).getByRole("log").getByText(line,{exact:true});
    await view.waitFor({timeout:45000});
    const ms=Date.now()-start;
    assert.equal(await view.count(),1);
    return ms;
  };
  try{
    const god=await show("god",overview);
    for(const users of [2,5,12]){
      while(pages.length<users){
        const [key,id]=accounts[pages.length-1];
        await show(key,base+"/convergence/play?campaign="+f.campaignId+"&character="+id+"&tab=conversation");
      }
      const peers=pages.slice(1);
      const before=await expectStreams(users);
      await wait(1600);
      const cpuBefore=runtime(pid),startBytes=responseBytes,eventsBefore=invalidations,priorCancellations=cancelledFetches;
      const ackMs:number[]=[],peerMs:number[]=[],frames:number[]=[];
      await god.bringToFront();
      const frameSample=god.evaluate(async()=>{
        const gaps:number[]=[];
        let last=performance.now();
        for(let i=0;i<60;i++){await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));const now=performance.now();gaps.push(Math.round(now-last));last=now;}
        return gaps;
      });
      for(let i=0;i<4;i++){
        const line="Tide signal "+users+" / "+i;
        const {ack,start}=await utter(god,line);
        const [completed,observed]=await Promise.all([ack,Promise.all(peers.map(p=>observe(p,line,start))),observe(god,line,start)]);
        ackMs.push(completed);peerMs.push(...observed);
        await wait(1150);
      }
      frames.push(...await Promise.race([frameSample,wait(15000).then(()=>{throw new Error("Frame sampling timeout");})]));
      const online=await stats();
      await Promise.all(peers.map(p=>p.context().setOffline(true)));
      await Promise.all(peers.map(p=>status(p,"reconnecting")));
      await expectStreams(1);
      const line="Offline signal "+users;
      const last=await utter(god,line);
      await Promise.all([last.ack,observe(god,line,last.start)]);
      const reconnect=Date.now();
      await Promise.all(peers.map(p=>p.context().setOffline(false)));
      const replayMs=await Promise.all(peers.map(p=>observe(p,line,reconnect)));
      const after=await expectStreams(users);
      const cpuAfter=runtime(pid);
      const heaps=await Promise.all(sessions.map(async s=>(await s.send("Performance.getMetrics")).metrics.find(m=>m.name==="JSHeapUsedSize")?.value??0));
      const row={users,owners:1,players:users-1,simulated:0,ackMs:summary(ackMs),peerMs:summary(peerMs),
        reconnectMs:summary(replayMs),framesMs:summary(frames),responseBytes:responseBytes-startBytes,
        abortedPosts:cancelledFetches-priorCancellations,invalidations:invalidations-eventsBefore,heaps:summary(heaps),before,online,after,cpuBefore,cpuAfter,failures:[...failures]};
      rows.push(row);
      await writeFile(path.join(out,"scale.json"),JSON.stringify(rows,null,2));
      await god.screenshot({path:path.join(out,"p4-"+users+"-people.png")});
      assert.deepEqual(failures,[]);
      h.complete(users+" independent Chromium accounts, 4 broadcasts and interrupted peer recovery, no duplicate messages");
    }
  }catch(error){
    await writeFile(path.join(out,"observed.json"),JSON.stringify({
      messages:(await pool.query("select content from session_chat_message where session_id=$1 order by id",[t.session])).rows,
      pages:await Promise.all(pages.map(async(p,i)=>{
        await p.screenshot({path:path.join(out,"p4-failure-"+i+".png")}).catch(()=>{});
        return {body:await tab(p).innerText({timeout:1000}).catch(()=>"closed"),
          draft:await tab(p).getByRole("textbox",{name:"Message to Scene",exact:true}).inputValue({timeout:1000}).catch(()=>"closed")};
      }))
    },null,2));
    throw error;
  }finally{
    await Promise.all(pages.map(p=>p.close()));
    const after=await expectStreams(0);
    await writeFile(path.join(out,"cleanup.json"),JSON.stringify({after,failures}));
  }
}
