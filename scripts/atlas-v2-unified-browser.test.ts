import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { clickCell } from "./atlas-v2-native-map-actions";
import sharp from "sharp";
import {ready} from "./atlas-v2-native-map-actions";
const out="artifacts/atlas-v2/unified/browser-"+Date.now();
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

    page.on("dialog",dialog=>{void dialog.accept();});
    page.on("response",res=>{if(res.status()>=400&&res.url().includes("/api/"))void res.text().then(t=>console.log(new URL(res.url()).pathname,res.status(),t.slice(0,300))).catch(()=>{});});
    page.setDefaultTimeout(25000);
    const button=(name:string)=>page.getByRole("button",{name,exact:true}),label=(name:string)=>page.getByLabel(name,{exact:true});
    await page.goto(base+"/worlds");
    await button("Create your first world").click();
    await page.getByLabel(/^World name/).fill("Image laboratory");
    await page.getByRole("dialog").getByRole("button",{name:"Create world",exact:true}).click();
    await page.getByRole("link",{name:"Open Image laboratory",exact:true}).click();
    await page.waitForURL(/\/worlds\/[0-9a-f-]{36}/);
    const worldId=new URL(page.url()).pathname.split("/").at(-1)!;
    await button("Atlas").click();await page.getByText("You are editing",{exact:true}).waitFor();
    async function upload(name:string,width:number,height:number,alpha=false){
     const background=alpha?"#e9455580":"#156695";
     const marks=await sharp({create:{width:Math.floor(width/4),height:Math.floor(height/2),channels:4,background:"#dbb964"}}).png().toBuffer();
     const source=sharp({create:{width,height,channels:4,background}}).composite([{input:marks,left:0,top:0}]);
     const buffer=await (alpha?source.png():source.jpeg()).toBuffer();
     await page.locator("label").filter({hasText:/^Choose map image/}).locator('input[type=file]:visible').first().setInputFiles({name:name+(alpha?".png":".jpg"),mimeType:alpha?"image/png":"image/jpeg",buffer});
     await page.locator("label").filter({hasText:"Creator credit"}).locator("input:visible").first().fill("Owned test");
     await page.getByLabel(/I created this artwork/).first().check();
     await button("Save image to my library").click();
    }
    const saved=async(n:number)=>{await page.getByRole("status").filter({hasText:"Saved · revision "+n}).first().waitFor();await ready(page);};
    await page.getByText("Create a map",{exact:true}).click();
    await button("Import existing map").click();
    await label("Map type").selectOption("world");
    await upload("Blue channel",4096,2048);
    await button("Choose another image").waitFor();
    await label("Physical units").selectOption("m");
    await label("Physical width").fill("2000000");
    await label("Physical height").fill("1000000");
    await label("Working detail").selectOption("4096");
    await page.screenshot({path:out+"/create.png"});
    await button("Create imported map").click();await saved(1);
    await page.getByText("Create a map",{exact:true}).click();
    const canvas=page.locator("canvas").first();
    await canvas.screenshot({path:out+"/world.png"});
    const layers=page.locator("summary").filter({hasText:/^Image layers/});
    await layers.click();await button("Unlock image").waitFor();assert.equal(await button("Remove image").count(),0);
    await button("Add image").click();
    await upload("Island",1024,512,true);
    await button("Edit image").click();
    await page.locator("summary:visible").filter({hasText:"Custom image position and size"}).first().click();
    await page.getByRole("spinbutton",{name:"Image width"}).fill("512");await page.getByRole("spinbutton",{name:"Image x"}).fill("540");await page.getByRole("spinbutton",{name:"Image angle"}).fill("15");
    await button("Apply image changes").click();
    await button("Lower image").click();await button("Raise image").click();
    await button("Lock image").click();
    await button("Save map").click();await saved(2);
    await page.reload();await saved(2);
    const row=(await fixture.pool.query("select document from world_pixel_map where world_id=$1",[worldId])).rows[0];
    assert.equal(row.document.images.length,2);
    assert.equal(row.document.images[1].angle,15);assert.equal(row.document.images[1].height,256);
    assert.equal(row.document.images[1].locked,true);
    await canvas.screenshot({path:out+"/mixed.png"});
    results.push("World created and exact JPEG and translucent PNG layers saved and reopened");
    await button("Grass").click();await clickCell(page,1024,512);
    await button("Save map").click();await saved(3);
    assert.deepEqual(errors,[]);
    await writeFile(out+"/passed.json",JSON.stringify(results));
    console.log(out,results);
   }catch(e){console.log(out,errors,(await page.locator("body").innerText()).slice(0,1250));await page.screenshot({path:out+"/failed.png"});throw e;}
   finally{await context.close();}
  });
 });
}
main().catch(error=>{console.error(error);process.exitCode=1;});
