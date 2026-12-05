import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import type { Page } from "playwright-core";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { chooseTile, clickCell, createMap, saveMap } from "./atlas-v2-native-map-actions";

const evidence="artifacts/atlas-v2-major-pass-5";
const password="Owned-Collaboration-Browser-Only!";
const actors=[
  {id:"owned-atlas-collaborator",name:"Atlas Owner",username:"atlascollabowner"},
  {id:"invited-atlas-editor",name:"Atlas Invited Editor",username:"atlascollabeditor"},
  {id:"invited-atlas-viewer",name:"Atlas Invited Viewer",username:"atlascollabviewer"},
] as const;

async function showTool(page: Page,name: string) {
  const tool=page.getByRole("button",{name,exact:true});
  if(!await tool.isVisible()) await page.getByRole("button",{name:"Browse tools",exact:true}).click();
  await tool.click();
}

async function main() {
  await mkdir(evidence,{recursive:true});
  await withAtlasV2Database(async fixture=>{
    await fixture.migrateCurrent();
    for(const actor of actors){
      await fixture.pool.query('insert into "user"(id,name,email,username) values($1,$2,$3,$4)',[actor.id,actor.name,`${actor.username}@example.invalid`,actor.username]);
      await fixture.pool.query("insert into user_role(user_id,role) values($1,'player')",[actor.id]);
      if(actor===actors[0])await fixture.pool.query("insert into user_role(user_id,role) values($1,'god')",[actor.id]);
      await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())",[`${actor.id}-password`,actor.id,await hashPassword(password)]);
    }
    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
      const contexts=await Promise.all(actors.map(async actor=>{
        const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
        const login=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username:actor.username,password}});
        assert.equal(login.status(),200);
        return context;
      }));
      const [,editorContext,viewerContext]=contexts;
      const [owner,editor,viewer]=await Promise.all(contexts.map(context=>context.newPage()));
      owner.on("dialog",dialog=>{void dialog.accept();});
      const errors:string[]=[];
      for(const page of [owner,editor,viewer])page.on("pageerror",error=>errors.push(error.message));
      try {
        await owner.goto(`${base}/worlds`);
        await owner.getByRole("button",{name:"Create your first world",exact:true}).click();
        await owner.getByLabel(/^World name/).fill("First Atlas collaboration");
        await owner.getByRole("dialog").getByRole("button",{name:"Create world",exact:true}).click();
        await owner.getByRole("link",{name:"Open First Atlas collaboration",exact:true}).click();
        await owner.waitForURL(/\/worlds\/[0-9a-f-]{36}/);
        const worldId=new URL(owner.url()).pathname.split("/").at(-1)!;
        const worldUrl=`${base}/worlds/${worldId}`, mapsUrl=`${base}/api/worlds/${worldId}/pixel-maps`;
        await owner.getByRole("button",{name:"Atlas",exact:true}).click();
        await owner.getByText("You are editing",{exact:true}).waitFor();
        const mapId=await createMap(owner,"Collaborative yard","tactical","0");
        await owner.getByLabel("Map visibility",{exact:true}).selectOption("world");
        await chooseTile(owner,"Crate");
        await showTool(owner,"object");
        await clickCell(owner,25,25);
        await chooseTile(owner,"Barrel");
        const recentArtwork=owner.getByText("Recent artwork",{exact:true});
        await recentArtwork.click();
        await recentArtwork.locator("..").getByRole("button",{name:"Crate",exact:true}).click();
        await owner.getByRole("button",{name:"Crate",exact:true,pressed:true}).waitFor();
        await recentArtwork.click();
        await chooseTile(owner,"Barrel");
        await showTool(owner,"object");
        await clickCell(owner,31,25);
        await owner.locator("summary").filter({hasText:/^Select and move objects$/}).click();
        await owner.getByLabel("Object at column 25, row 25",{exact:true}).check();
        await owner.getByLabel("Object at column 31, row 25",{exact:true}).check();
        await owner.getByLabel("Move columns",{exact:true}).fill("2");
        await owner.getByLabel("Move rows",{exact:true}).fill("3");
        await owner.getByRole("button",{name:"Preview object move",exact:true}).click();
        await owner.getByRole("button",{name:"Cancel preview",exact:true}).click();
        await owner.getByRole("button",{name:"Preview object move",exact:true}).click();
        await owner.getByRole("button",{name:"Apply object move",exact:true}).click();
        await owner.getByRole("button",{name:"Add layer",exact:true}).click();
        await owner.getByText("Rename or manage layer",{exact:true}).click();
        await owner.getByLabel("Layer name",{exact:true}).fill("Yard furnishings");
        await owner.getByRole("button",{name:"Rename layer",exact:true}).click();
        await owner.getByLabel("Move columns",{exact:true}).fill("0");
        await owner.getByLabel("Move rows",{exact:true}).fill("0");
        await owner.getByRole("combobox",{name:"Move to layer",exact:true}).selectOption({label:"Yard furnishings"});
        await owner.getByRole("button",{name:"Preview object move",exact:true}).click();
        await owner.getByText("When applied, these objects will draw on Yard furnishings.",{exact:true}).waitFor();
        await owner.getByRole("button",{name:"Apply object move",exact:true}).click();
        await owner.getByLabel("Active layer",{exact:true}).selectOption({label:"Ground"});
        await chooseTile(owner,"Dirt");
        await showTool(owner,"fill");
        await clickCell(owner,22,22);
        const fillPreview=owner.getByRole("region",{name:"Review map edit",exact:true});
        const applyFill=fillPreview.getByRole("button",{name:"Apply fill",exact:true});
        await applyFill.waitFor();
        assert.ok(await applyFill.evaluate(button=>{
          const bounds=button.getBoundingClientRect();
          const target=document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+bounds.height/2);
          return !!target&&button.contains(target);
        }),"Apply fill is reachable without scrolling the canvas out from under its sticky toolbar");
        await owner.screenshot({path:`${evidence}/5b-fill-preview.png`});
        await fillPreview.getByRole("button",{name:"Cancel edit preview",exact:true}).click();
        await fillPreview.waitFor({state:"hidden"});
        await clickCell(owner,22,22);
        await fillPreview.getByRole("button",{name:"Apply fill",exact:true}).click();
        await owner.getByLabel("Selected kit name",{exact:true}).fill("Yard fittings");
        const [kit]=await Promise.all([owner.waitForEvent("download"),owner.getByRole("button",{name:"Export selected objects as kit",exact:true}).click()]);
        await kit.saveAs(`${evidence}/5b-selected-yard-arrangement.json`);
        await showTool(owner,"select");
        await clickCell(owner,27,28);
        await owner.getByText("Protect map areas",{exact:true}).click();
        await owner.getByLabel("Protected area name",{exact:true}).fill("Yard arrangement");
        await owner.getByRole("button",{name:"Protect selected area",exact:true}).click();
        await showTool(owner,"brush");
        await chooseTile(owner,"Shallow water");
        await clickCell(owner,27,28);
        await owner.getByRole("alert").filter({hasText:"Yard arrangement"}).waitFor();
        await saveMap(owner,2);
        const saved=(await fixture.pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;
        assert.deepEqual(saved.objects.map((object:{x:number;y:number})=>[object.x,object.y]),[[27,28],[33,28]]);
        const furnishingLayer=saved.layers.find((layer:{name:string})=>layer.name==="Yard furnishings");
        assert.ok(furnishingLayer);
        assert.deepEqual(saved.objects.map((object:{layer:string})=>object.layer),[furnishingLayer.id,furnishingLayer.id]);
        assert.equal(saved.protectedAreas[0].name,"Yard arrangement");
        assert.ok(Object.keys(saved.chunks).length>0,"The previewed fill was saved after explicit application");

        async function accessPanel(){
          await owner.getByRole("button",{name:"Manage access",exact:true}).click();
          const panel=owner.getByRole("dialog",{name:"Manage World access",exact:true});
          await panel.waitFor();
          return panel;
        }
        async function invite(index:1|2,role:"viewer"|"editor"){
          const panel=await accessPanel();
          await panel.getByRole("button",{name:"Invite Viewer or Editor",exact:true}).click();
          await panel.getByRole("textbox",{name:/^Exact registered username Exact usernames only/}).fill(actors[index].username);
          await panel.getByLabel(/^World role/).selectOption(role);
          const protectedAccess=panel.getByLabel(/Allow protected creator material/);
          await protectedAccess.setChecked(role==="editor");
          await panel.getByRole("button",{name:"Review invitation",exact:true}).click();
          await panel.getByRole("button",{name:"Send invitation",exact:true}).click();
          await panel.getByText("Access settings saved.",{exact:false}).waitFor();
          await panel.getByRole("button",{name:"Close",exact:true}).click();
        }
        await invite(1,"editor");
        await invite(2,"viewer");
        for(const [page,context]of [[editor,editorContext],[viewer,viewerContext]] as const){
          const pending=await context.request.get(`${mapsUrl}?id=${mapId}`);
          assert.equal(pending.status(),404,await pending.text());
          await page.goto(`${base}/worlds`);
          await page.getByRole("button",{name:"Accept invitation",exact:true}).click();
          await page.getByRole("button",{name:"Accept invitation",exact:true}).waitFor({state:"hidden"});
          await page.goto(`${worldUrl}?tab=atlas&pixelMap=${mapId}`);
          await page.getByRole("region",{name:"Map canvas: Collaborative yard",exact:true}).waitFor();
        }
        const projected=await viewerContext.request.get(`${mapsUrl}?id=${mapId}&manifest=1`);
        assert.equal(projected.status(),200);
        assert.match(projected.headers()["cache-control"],/no-store/);
        assert.ok(!(await projected.text()).includes("Yard arrangement"));
        assert.equal((await viewerContext.request.post(mapsUrl,{headers:{Origin:base},data:{action:"archive",mapId,revision:2,requestId:randomUUID()}})).status(),403);
        assert.equal((await viewerContext.request.get(`${mapsUrl}/portable?id=${mapId}&revision=2`,{headers:{"X-World-Actor":actors[2].id}})).status(),403);
        await editor.getByRole("button",{name:"Request editing control",exact:true}).click();
        await editor.getByRole("button",{name:"Request sent",exact:true}).waitFor();
        const panel=await accessPanel();
        await panel.getByRole("button",{name:"Approve handoff to Atlas Invited Editor",exact:true}).click();
        await panel.getByText("Access settings saved.",{exact:false}).waitFor();
        await panel.getByRole("button",{name:"Close",exact:true}).click();
        await editor.getByRole("button",{name:"Check editing status",exact:true}).click();
        await editor.getByText("You are editing",{exact:true}).waitFor();
        let editorProof:string|undefined;
        editor.on("request",request=>{const proof=request.headers()["x-world-editor"];if(proof)editorProof=proof;});
        await editor.getByLabel("Description",{exact:true}).fill("Accepted invited editing contribution.");
        await saveMap(editor,3);
        assert.ok(editorProof);
        const old=await editorContext.request.post(mapsUrl,{headers:{Origin:base,"X-World-Editor":editorProof!},data:{
          action:"save",requestId:randomUUID(),mapId,revision:2,name:"Stale edit",description:"",geographyId:null,protected:false,document:saved,bodies:{},
        }});
        assert.equal(old.status(),409);
        assert.match(await old.text(),/newer map revision/);
        await editor.getByText("Saved history and checkpoints",{exact:true}).click();
        await editor.getByLabel("Checkpoint label",{exact:true}).fill("Accepted editor layout");
        await editor.getByRole("button",{name:"Create checkpoint",exact:true}).click();
        await editor.getByRole("button",{name:"View checkpoint Accepted editor layout",exact:true}).waitFor();
        await editor.screenshot({path:`${evidence}/5c-editor-checkpoint.png`});
        const revoke=await accessPanel();
        await revoke.getByRole("heading",{level:4,name:/^Atlas Invited Editor/}).locator("..").getByRole("button",{name:"Revoke Access",exact:true}).click();
        await revoke.getByText("Access settings saved.",{exact:false}).waitFor();
        assert.equal((await editorContext.request.get(`${mapsUrl}?id=${mapId}`)).status(),404);
        assert.equal((await editorContext.request.post(mapsUrl,{headers:{Origin:base,"X-World-Editor":editorProof!},data:{action:"archive",mapId,revision:3,requestId:randomUUID()}})).status(),404);
        assert.equal((await fixture.pool.query("select count(*)::int count from world_pixel_map_version where map_id=$1",[mapId])).rows[0].count,3);
        assert.deepEqual(errors,[]);
      } catch(error) {
        for(const [label,page]of [["owner",owner],["editor",editor],["viewer",viewer]]as const)await page.screenshot({path:`${evidence}/5c-native-failure-${label}.png`}).catch(()=>{});
        throw error;
      } finally {await Promise.all(contexts.map(context=>context.close()));}
    });
  },183);
  await writeFile(`${evidence}/5b-5c-authoring-collaboration.json`,JSON.stringify({passed:true,accounts:3,native:true}));
  console.log("PASS native Atlas group moves and layer changes, area protection, invitation, editing control, revision conflict, checkpoint and revocation");
}

main().catch(error=>{console.error(error);process.exitCode=1;});
