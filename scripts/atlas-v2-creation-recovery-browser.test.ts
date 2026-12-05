import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {hashPassword} from "better-auth/crypto";
import {withAtlasV2Database} from "./atlas-v2-disposable-fixture";
import {withAtlasV2Browser} from "./atlas-v2-owned-browser";
async function main(){await withAtlasV2Database(async f=>{
 await f.migrateCurrent();const actor="creation-recovery",username="creationrecovery",password="Owned-Creation-Recovery-Only!";await f.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"creation-recovery@example.invalid",username]);await f.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);await f.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('creation-recovery-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);const worldId=await(await import("../src/features/worlds/world-service")).createWorld(actor,{name:"Owned interrupted creation"});
 await withAtlasV2Browser(f.root,f.databaseUrl,async(browser,base)=>{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),p=await context.newPage(),errors:string[]=[],requests:unknown[]=[];p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>{void d.accept();});
  try{
   assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);await p.goto(`${base}/worlds/${worldId}?tab=atlas`);await p.getByText("You are editing",{exact:true}).waitFor();let fail=true;await p.route(`**/api/worlds/${worldId}/pixel-maps`,async route=>{if(route.request().method()!=="POST"){await route.continue();return;}requests.push(route.request().postDataJSON());if(fail){fail=false;await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Owned fixture: creation never reached the server"})});}else await route.continue();});
   await p.getByText("Create a map",{exact:true}).click();await p.getByLabel("New map name",{exact:true}).fill("Recovered first map");await p.getByLabel("Map type",{exact:true}).selectOption("tactical");
   // The retry card can appear while IndexedDB is still writing. The editor sends
   // the original request only after the draft and its metadata are committed.
   const [interrupted] = await Promise.all([
    p.waitForResponse(response=>response.url()===`${base}/api/worlds/${worldId}/pixel-maps`&&response.request().method()==="POST"),
    p.getByRole("button",{name:"Create map",exact:true}).click(),
   ]);
   assert.equal(interrupted.status(),503);
   await p.getByRole("alert").filter({hasText:"Owned fixture: creation never reached the server"}).waitFor();
   assert.equal(await p.getByRole("button",{name:"Retry original creation",exact:true}).isEnabled(),true);
   assert.equal(requests.length,1);
   assert.equal((await f.pool.query("select count(*)::int n from world_pixel_map where world_id=$1",[worldId])).rows[0].n,0);
   await p.reload();await p.getByText("You are editing",{exact:true}).waitFor();await p.getByText("Other retained maps on this device",{exact:true}).click();await p.getByRole("button",{name:/^Open retained map /}).click();await p.getByRole("button",{name:"Retry original creation",exact:true}).waitFor();await p.getByRole("button",{name:"Retry original creation",exact:true}).click();await p.getByRole("region",{name:"Map canvas: Recovered first map",exact:true}).waitFor();await p.waitForFunction(()=>document.querySelector('[aria-label^="Map canvas:"]')?.getAttribute("aria-busy")==="false",undefined,{timeout:60000});const rows=(await f.pool.query("select id,revision,document from world_pixel_map where world_id=$1",[worldId])).rows;assert.equal(rows.length,1);assert.equal(rows[0].revision,1);assert.deepEqual(rows[0].document.calibration,{unit:"ft",x:3,y:3});assert.deepEqual(requests[1],requests[0]);assert.equal(requests.length,2);await p.waitForFunction(()=>new Promise<boolean>((resolve,reject)=>{const open=indexedDB.open("serrian-atlas-pixel-drafts-v1",1);open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,tx=db.transaction(["drafts","draft-metadata"],"readonly"),a=tx.objectStore("drafts").count(),b=tx.objectStore("draft-metadata").count();tx.oncomplete=()=>{const empty=a.result===0&&b.result===0;db.close();resolve(empty);};};}),undefined,{timeout:30000});assert.deepEqual(errors,[]);
   await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-creation-recovered.png"});await writeFile("artifacts/atlas-v2-major-pass-3/3f-creation-recovery-results.json",JSON.stringify({passed:true,actualFirstCreateNeverCommitted:true,reloadWorldMetadataDiscovery:true,originalRequestExact:true,mapCount:1,revision:1,ownerEnvironmentAccess:false},null,2));
  }catch(e){await p.screenshot({path:"artifacts/atlas-v2-major-pass-3/3f-native-creation-failure.png"}).catch(()=>{});await writeFile("artifacts/atlas-v2-major-pass-3/3f-native-creation-failure.json",JSON.stringify({text:await p.locator("body").innerText(),errors},null,2));throw e;}finally{await context.close();}
 });
});console.log("PASS native interrupted first creation, reload discovery and exact single-revision retry; no owner environment accessed");}
main().catch(e=>{console.error(e);process.exitCode=1;});
