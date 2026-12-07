import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import type { Page } from "playwright-core";
import sharp from "sharp";
import { expandChunk, type MapChunk, type MapDocument } from "../src/features/map-rendering/map-document";
import { artworkPackage } from "../src/features/map-rendering/artwork-package";
import { readArtworkZip } from "../src/features/worlds/artwork-zip";
import { clickCell, chooseTile, createMap, ready, saveMap } from "./atlas-v2-native-map-actions";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";

const output = "artifacts/atlas-v2/direct-artwork-upload";
const button = (page:Page,name:string) => page.getByRole("button",{name,exact:true});
const label = (page:Page,name:string) => page.getByLabel(name,{exact:true});

async function fileChooser(page:Page,action:string,source:string) {
  const open=page.waitForEvent("filechooser");
  await button(page,action).click();
  await (await open).setFiles(source);
}

async function artworkSheet(name:string,connected:boolean) {
  const frames=await Promise.all(Array.from({length:16},(_,index)=>{
    const background=connected?"none":index%2?"#908078":"#a09083";
    const edge=[["M32 32L32 0",1],["M32 32L64 32",2],["M32 32L32 64",4],["M32 32L0 32",8]] as const;
    const legs=connected?edge.filter(([,mark])=>index&mark).map(([d])=>`<path d="${d}"/>`).join(""):"";
    const svg=Buffer.from(`<svg width="64" height="64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="${background}"/><g fill="none" stroke="#616a6d" stroke-width="16">${legs}</g>${connected?'<circle cx="32" cy="32" r="8" fill="#616a6d"/>':'<path d="M 0,32 64,32 M 32,0 32,64" stroke="#6d5a54" opacity=".6"/>'}</svg>`);
    return sharp(svg).png().toBuffer();
  }));
  const file=path.resolve(output,`${name}.png`);
  await sharp(frames,{join:{across:4}}).png().toFile(file);
  return file;
}

async function main() {
  await mkdir(output,{recursive:true});
  const paving=await artworkSheet("Direct stone floor",false);
  const roads=await artworkSheet("Direct connecting roads",true);
  const tree="public/atlas-v2/starter/v2/sample-tree.png";
  await withAtlasV2Database(async fixture=>{
    await fixture.migrateCurrent();
    const actor="owned-direct-atlas-art", password="Owned-Atlas-Direct-Artwork-Only!";
    const {pool}=fixture;
    await pool.query('insert into "user"(id,name,email,username,display_username,email_verified) values($1,$1,$2,$3,$3,true)',[actor,`${actor}@example.invalid`,"directatlas"]);
    await pool.query("insert into user_role(user_id,role) values($1,'god')",[actor]);
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values($1,'local:credential',$2,'credential',$2,$3,now())",[`${actor}-credential`,actor,await hashPassword(password)]);
    const worldId=await(await import("../src/features/worlds/world-service")).createWorld(actor,{name:"Owned direct artwork World"});
    await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
      const context=await browser.newContext({viewport:{width:1440,height:1024},acceptDownloads:true});
      const login=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username:"directatlas",password}});
      assert.equal(login.status(),200,await login.text());
      const page=await context.newPage();
      const title="Direct artwork map";
      try {
        await page.goto(`${base}/worlds/${worldId}?tab=atlas`);
        await page.getByText("You are editing",{exact:true}).waitFor();
        const mapId=await createMap(page,title,"tactical");
        await button(page,"Fit map").click();
        await label(page,"Map artwork collection").selectOption("starter");
        await chooseTile(page,"Grass");
        await button(page,"brush").click();
        await clickCell(page,15,19);
        await button(page,"Save changes").waitFor();

        await page.locator("summary").filter({hasText:/^Artwork library$/}).click();
        async function uploadMapImage(file:string,name:string,use:"object"|"tiles"|"connected",category:string) {
          await button(page,"Add artwork to this map").click();
          await label(page,"Artwork type").selectOption(use);
          await label(page,"Artwork category").selectOption(category);
          await fileChooser(page,"Choose image",file);
          await label(page,"Artwork name").fill(name);
          await label(page,"I created this artwork").check();
          if(use==="object") {
            await label(page,"Width in map squares").fill("2");
            await label(page,"Height in map squares").fill("3");
          } else {
            await label(page,"How is the sheet divided?").selectOption({label:"4 across × 4 down"});
            if(use==="connected")await label(page,"The previews show the right pieces and directions").check();
          }
          await page.getByRole("img",{name:`Preview of ${name}`,exact:true}).evaluate((image:HTMLImageElement)=>image.decode());
          await page.getByRole("region",{name:"Artwork for this map",exact:true}).screenshot({path:path.join(output,`${use}-preview.png`)});
          await button(page,"Save and add artwork").click();
          await page.getByRole("status").filter({hasText:`${name} is ready`}).waitFor();
          await ready(page);
        }
        await uploadMapImage(tree,"Direct garden tree","object","Plants and trees");
        await clickCell(page,23,29);
        await uploadMapImage(paving,"Direct stone floor","tiles","Floors");
        await clickCell(page,18,21);
        await uploadMapImage(roads,"Direct connecting roads","connected","Roads and paths");
        await label(page,"Automatically join matching tiles").check();
        for(const [x,y] of [[32,26],[31,26],[33,26],[32,25],[32,27]])await clickCell(page,x,y);
        await saveMap(page,2);
        const current:MapDocument=(await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;
        const imported=(await pool.query("select manifest from artwork_collection_version where author_id=$1",[actor])).rows.flatMap(row=>row.manifest.assets);
        const exact=Object.fromEntries(imported.map(asset=>[asset.name,asset.id]));
        const row=current.objects.find(object=>object.tile.artwork===exact["Direct garden tree"]);
        assert.ok(row);
        assert.deepEqual([row.width,row.height,row.anchorY],[2,3,1]);
        const bodies=(await pool.query("select hash,body from world_pixel_chunk where hash=any($1::text[])",[Object.values(current.chunks)])).rows as {hash:string;body:MapChunk}[];
        const byHash=new Map(bodies.map(row=>[row.hash,expandChunk(row.body)]));
        const tile=(x:number,y:number)=>byHash.get(current.chunks[`${current.layers[0].id}:${Math.floor(x/32)}:${Math.floor(y/32)}`])?.[(y%32)*32+x%32];
        assert.equal(tile(15,19)?.artwork,"starter");
        assert.equal(tile(18,21)?.artwork,exact["Direct stone floor"]);
        assert.deepEqual([tile(32,26)?.artwork,tile(32,26)?.frame],[exact["Direct connecting roads"],15]);
        await page.screenshot({path:path.join(output,"saved-map.png")});

        await button(page,"Add artwork to this map").click();
        await page.getByText("Import a collection or construction kit",{exact:true}).click();
        await fileChooser(page,"Choose artwork ZIP","public/atlas-v2/packages/construction-example-v2.zip");
        await button(page,"Preview collection").click();
        await button(page,"Save collection").click({timeout:90000});
        await page.getByRole("status").filter({hasText:"is ready in the artwork library"}).waitFor();

        await page.goto(`${base}/artwork`);
        await label(page,"Find artwork").fill("Direct garden tree");
        await button(page,"Search collections").click();
        await label(page,"Filter by use").selectOption("objects");
        await label(page,"Manage collection").getByRole("option",{name:/^Direct garden tree/}).waitFor({state:"attached"});
        await label(page,"Manage collection").selectOption({label:"Direct garden tree · v1"});
        await page.getByText("Where this artwork is used",{exact:true}).click();
        await page.getByText(`Atlas map · ${title}`,{exact:true}).waitFor();
        const downloading=page.waitForEvent("download");
        await page.getByRole("link",{name:"Export exact version",exact:true}).click();
        const files=readArtworkZip(await readFile(await(await downloading).path()));
        const manifest=artworkPackage.parse(JSON.parse(files.get("manifest.json")!.toString("utf8")));
        assert.deepEqual(files.get(manifest.assets[0].file.path),await readFile(tree));
        await page.screenshot({path:path.join(output,"library-assignment.png")});
        await writeFile(path.join(output,"qualification.json"),JSON.stringify({ mapId, directObject:true, directTiles:true, connectedCrossing:true, priorPaintRetained:true, nativePortableKitImport:true, locatedInLibrary:true, exportedOriginalBytes:true },null,2)+"\n");
      } catch (error) {
        await page.screenshot({path:path.join(output,"failure.png"),fullPage:true}).catch(()=>{});
        throw error;
      } finally { await context.close(); }
    },{artworkWrites:true});
  });
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
