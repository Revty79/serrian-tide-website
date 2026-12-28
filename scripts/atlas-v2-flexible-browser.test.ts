import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { clickCell,createMap,saveMap } from "./atlas-v2-native-map-actions";
import sharp from "sharp";
import {ready} from "./atlas-v2-native-map-actions";
const out="artifacts/atlas-v2/flexible/editor-"+Date.now();
async function main() {
 await mkdir(out,{recursive:true});
 const results: string[] = [];
 await withAtlasV2Database(async fixture => {
  await fixture.migrateCurrent();
  const actor="workspace-fixture-owner",username="workspacefixture",password="Owned-Workspace-Only-Password!";
  await fixture.pool.query('insert into "user"(id,name,email,username,display_username,email_verified)values($1,$1,$2,$3,$3,true)',[actor,"workspace@example.invalid",username]);
  await fixture.pool.query("insert into user_role(user_id,role)values($1,'god')",[actor]);
  await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('workspace-credential','local:credential',$1,'credential',$1,$2,now())",[actor,await hashPassword(password)]);
  await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
   const context=await browser.newContext({viewport:{width:1680,height:1100}}),page=await context.newPage(),errors:string[]=[];
   page.on("pageerror",error=>errors.push(error.message));
   try {
    assert.equal((await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}})).status(),200);

    let cancel=false;
    const dialogs:string[]=[];
    page.on("dialog",dialog=>{dialogs.push(dialog.message());if(cancel)void dialog.dismiss();else void dialog.accept();});
    page.on("response",res=>{if(res.status()>=400&&res.url().includes("/api/"))void res.text().then(t=>console.log(new URL(res.url()).pathname,res.status(),t.slice(0,300))).catch(()=>{});});
    page.setDefaultTimeout(25000);
    const button=(name:string)=>page.getByRole("button",{name,exact:true}),label=(name:string)=>page.getByLabel(name,{exact:true});
    await page.goto(base+"/worlds");
    await button("Create your first world").click();
    await page.getByLabel(/^World name/).fill("Image laboratory");
    await page.getByRole("dialog").getByRole("button",{name:"Create world",exact:true}).click();
    await page.getByRole("link",{name:"Open Image laboratory",exact:true}).click();
    await page.waitForURL(/\/worlds\/[0-9a-f-]{36}/);
    await button("Atlas").click();await page.getByText("You are editing",{exact:true}).waitFor();
    const sizes:[number,number][]=[[128,64],[256,128],[512,256],[1024,512],[512,1024],[256,256],[357,149]];
    const width=label("Width in cells"),height=label("Height in cells");
    await page.getByText("Create a map",{exact:true}).click();
    await label("Map type").selectOption("world");
    assert.deepEqual([await width.inputValue(),await height.inputValue()],["512","256"]);
    for(const [i,preset] of ["Small","Medium","Large","Extra Large"].entries()){
      const [w,h]=sizes[i];await button(preset+" World · "+w+" × "+h).click();
      await page.getByRole("img",{name:"Map proportions "+w+" by "+h,exact:true}).waitFor();
    }
    await button("Custom").click();await label("Lock map proportions").check();
    await width.fill("600");assert.equal(await height.inputValue(),"300");
    await button("Swap width and height").click();await height.fill("1024");assert.equal(await width.inputValue(),"512");
    await label("Lock map proportions").uncheck();await width.fill("513");
    assert.ok(await button("Create map").isDisabled());
    await page.getByText(/A new World can have up to/).waitFor();
    const camera=async()=>JSON.parse((await page.locator("[data-map-camera]").getAttribute("data-map-camera"))!) as {x:number;y:number;zoom:number};
    const canvas=page.getByRole("region",{name:/^Map canvas:/}).locator("canvas");
    async function fitted(w:number,h:number){
      await ready(page);
      await page.waitForFunction(([w,h])=>{
        const el=document.querySelector("[data-map-camera]");if(!el)return false;
        const c=JSON.parse(el.getAttribute("data-map-camera")!);
        const box=el.querySelector("canvas")!.getBoundingClientRect();
        return Math.abs(c.x-w/2)<.01&&Math.abs(c.y-h/2)<.01&&Math.abs(Math.max(c.zoom*64*w/box.width,c.zoom*64*h/box.height)-.94)<.005;
      },[w,h]);
      assert.equal(await canvas.count(),1);
    }
    async function checkPaint(w:number,h:number,phase:string){
      // The same 32-cell chunk contains both an island and unpainted sea.
      // Confirm the actual pixels after the revision-pinned windows arrive.
      await page.mouse.move(3,3);
      for(let attempt=0;attempt<16;attempt++){
        await ready(page);
        const raster=await canvas.screenshot({path:out+"/"+w+"x"+h+"-"+phase+".png"});
        const {data,info}=await sharp(raster).removeAlpha().raw().toBuffer({resolveWithObject:true});
        const k=.94*Math.min(info.width/w,info.height/h);
        const rgb=(n:number)=>{
          const offset=3*(Math.round(info.height/2+n*k)*info.width+Math.round(info.width/2+n*k));
          return data.subarray(offset,offset+3);
        };
        if(rgb(15)[1]>rgb(15)[2]&&rgb(28)[1]<rgb(28)[2])return;
        await page.waitForTimeout(220);
      }
      assert.fail("Fitted view lost the circular coast on "+w+"x"+h+" after "+phase);
    }
    const ids:string[]=[];
    for(const [w,h] of sizes){
      const name="Study "+w+" by "+h;
      const id=await createMap(page,name,"world","5",undefined,[w,h]);ids.push(id);
      await fitted(w,h);
      await button("Grass").click();await button("brush").click();
      await label("Brush presets").selectOption("64");await label("Brush shape").selectOption("circle");
      assert.equal(await label("Brush size").inputValue(),"64");
      const before=Date.now();
      await clickCell(page,Math.floor(w/2),Math.floor(h/2));
      const changes=page.locator('strong[role="status"]').filter({hasText:/Unsaved changes/});
      await changes.first().waitFor();
      const latency=Date.now()-before;
      await page.getByRole("button",{name:/^Undo \(/}).click();await ready(page);
      await page.getByRole("button",{name:/^Redo \(/}).click();await ready(page);
      await changes.first().waitFor();
      await button("Fit map").click();await fitted(w,h);
      await canvas.scrollIntoViewIfNeeded();
      const b=(await canvas.boundingBox())!,x=b.x+b.width/2+15,y=b.y+b.height/2;
      const c=await camera(),scroll=await page.evaluate(()=>scrollY);
      await page.mouse.move(x,y);await page.mouse.wheel(0,-420);
      await ready(page);
      const z=await camera();
      assert.ok(z.zoom>c.zoom,"Wheel zooms in");
      assert.ok(Math.abs((z.x-c.x)*64*z.zoom-15*(z.zoom/c.zoom-1))<2,"Pointer stays over the same location");
      assert.equal(await page.evaluate(()=>scrollY),scroll);
      await page.mouse.down({button:"middle"});await page.mouse.move(x+42,y+15,{steps:5});await page.mouse.up({button:"middle"});
      await ready(page);assert.ok((await camera()).x<z.x);
      await button("Reset view").click();await fitted(w,h);
      if(w===512&&h===256){
        await page.setViewportSize({width:1320,height:940});await fitted(w,h);
        await button("Properties panel").click();await fitted(w,h);
        await button("Properties panel").click();await page.setViewportSize({width:1680,height:1100});await fitted(w,h);
      }
      await button("Zoom in").click();await button("Zoom in").click();await ready(page);
      await label("Brush presets").selectOption("1");await button("erase").click();
      await clickCell(page,Math.floor(w/2),Math.floor(h/2));
      await saveMap(page);await button("Fit map").click();await fitted(w,h);
      const {document}= (await fixture.pool.query("select document from world_pixel_map where id=$1",[id])).rows[0];
      assert.deepEqual([document.width,document.height],[w,h]);assert.ok(Object.keys(document.chunks).length>0);
      await checkPaint(w,h,"save");
      const log=name+" · click to unsaved "+latency+" ms";console.log(log);results.push(log);
    }
    await page.reload();await page.getByText("You are editing",{exact:true}).waitFor();
    for(const [i,id] of ids.entries()){
      const [w,h]=sizes[i];
      await label("Open map").selectOption(id);
      await page.getByRole("region",{name:"Map canvas: Study "+w+" by "+h,exact:true}).waitFor();
      await fitted(w,h);
      await checkPaint(w,h,"reopen");
      const section=(name:string)=>page.locator("summary").filter({hasText:new RegExp("^"+name+"$")});
      for(const name of ["Export or print map","Export settings"])if(!await section(name).evaluate(s=>s.closest("details")!.open))await section(name).click();
      await label("Map title").uncheck();await label("Cell scale").uncheck();await label("Export format").selectOption("png");
      const event=page.waitForEvent("download");await button("Download map image").click();
      const path=out+"/"+w+"x"+h+"-export.png";
      await (await event).saveAs(path);
      const {data,info}=await sharp(path).removeAlpha().raw().toBuffer({resolveWithObject:true});
      const scale=1536/Math.max(w,h),mapHeight=Math.round(h*scale);
      assert.equal(info.width,Math.round(w*scale));
      // A single mandatory starter artwork credit occupies 35 extra pixels.
      // Check the actual map edge in the file independently of the settings.
      assert.equal(info.height,mapHeight+35);
      const rgb=(y:number)=>[...data.subarray(y*info.width*3+3,y*info.width*3+6)];
      assert.ok(rgb(mapHeight-1)[2]>rgb(mapHeight-1)[0],"Ocean reaches bottom of map");
      assert.deepEqual(rgb(mapHeight+1),[245,242,235],"Credit strip starts below the map");
      const sample=(n:number)=>{
        const i=(Math.round(mapHeight/2+n*scale)*info.width+Math.round(info.width/2+n*scale))*3;
        return data.subarray(i,i+3);
      };
      assert.ok(sample(15)[1]>sample(15)[2]&&sample(28)[1]<sample(28)[2],"PNG preserves island and open sea within one chunk");
      console.log("Reopen and export",w,h,info.width,mapHeight,"plus credit");
    }
    results.push("Seven saved document extents, reopened canvases and exported PNG proportions");
    await page.getByText("Map size and resize",{exact:true}).click();
    await page.getByText("Resize map",{exact:true}).click();
    await label("Proposed width").fill("90");
    await label("Resize anchor").selectOption({label:"Top right"});
    await page.getByRole("img",{name:"Canvas resize preview"}).waitFor();
    await page.getByRole("alert").filter({hasText:"Shrinking removes content"}).waitFor();
    cancel=true;const prompt=page.waitForEvent("dialog");await button("Review resize").click();await prompt;
    await page.getByRole("status").filter({hasText:/Saved.*revision 2/}).first().waitFor();
    assert.match(dialogs.at(-1)!,/crop [1-9]\d* artwork cells/);
    assert.match(dialogs.at(-1)!,/Confirm crop/);
    await fitted(357,149);assert.ok(await button("Save changes").isDisabled());
    cancel=false;await button("Review resize").click();await saveMap(page,3);await fitted(90,149);
    const {rows}=await fixture.pool.query("select revision,snapshot from world_pixel_map_version where map_id=$1 order by revision",[ids.at(-1)]);
    assert.equal(rows.length,3);assert.equal(rows[1].snapshot.document.width,357);
    assert.ok(Object.keys(rows[1].snapshot.document.chunks).length>0);
    assert.equal(rows[2].snapshot.document.width,90);
    results.push("Destructive resize cancelled, reviewed again and saved with the complete preceding revision");
    assert.deepEqual(errors,[]);
    await writeFile(out+"/passed.json",JSON.stringify(results));
    console.log(out,results);
   }catch(e){console.log(out,errors,(await page.locator("body").innerText()).slice(0,1250));await page.screenshot({path:out+"/failed.png"});throw e;}
   finally{await context.close();}
  });
 });
}
main().catch(error=>{console.error(error);process.exitCode=1;});
