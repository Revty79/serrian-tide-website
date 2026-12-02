import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {hashPassword} from "better-auth/crypto";
import type pg from "pg";
import {withAtlasV2Browser} from "./atlas-v2-owned-browser";

export async function authoringBrowserJourney(fixture:{pool:pg.Pool;root:string;databaseUrl:string},continuity:{worldId:string;campaignId:number},sourceId:string,privateOtherWorld:string){
 const password="Atlas-V2-Owned-Authoring-Fixture!",username="atlasgodb",actorId="god-b",groups:string[]=[];
 await fixture.pool.query('update "user" set email_verified=true,username=$2,display_username=$2 where id=$1',[actorId,username]);await fixture.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at)values('atlas-authoring-browser-credential','local:credential',$1,'credential',$1,$2,now())",[actorId,await hashPassword(password)]);
 await withAtlasV2Browser(fixture.root,fixture.databaseUrl,async(browser,base)=>{
  const context=await browser.newContext({viewport:{width:1440,height:1100}});
  try{
   const login=await context.request.post(`${base}/api/auth/sign-in/username`,{headers:{Origin:base},data:{username,password}});assert.equal(login.status(),200);
   const page=await context.newPage(),errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(`${base}/worlds/${continuity.worldId}?tab=overview`);await page.getByLabel("Campaign continuity").getByRole("link",{name:"Definition Campaign god-b",exact:true}).waitFor();assert.ok((await page.getByLabel("Campaign continuity").innerText()).includes("Atlas V2 complete definition source"));assert.equal((await page.locator("body").innerText()).includes("CREATOR-PRIVATE-"),false);
   await page.getByRole("button",{name:"Regions",exact:true}).click();await page.getByRole("button",{name:"Create region",exact:true}).click();await page.getByLabel("Name",{exact:true}).fill("Browser-created Campaign region");await page.getByLabel("Description",{exact:true}).fill("Independent descriptive geography created through the actual World workspace");await page.getByRole("button",{name:"Save definition",exact:true}).click();await page.getByRole("status").filter({hasText:"Definition saved."}).waitFor();
   assert.equal((await fixture.pool.query("select count(*)::int n from world_geography where world_id=$1 and name='Browser-created Campaign region'",[continuity.worldId])).rows[0].n,1);assert.equal((await fixture.pool.query("select count(*)::int n from world_geography where world_id=$1 and name='Browser-created Campaign region'",[sourceId])).rows[0].n,0);
   await page.screenshot({path:"artifacts/atlas-v2/pass-1d-browser-regions.png",fullPage:true});groups.push("actual Worlds UI identifies Campaign/source/baseline, withholds creator-private markers, and creates an isolated nonspatial region");
   await page.getByRole("button",{name:"Gameplay",exact:true}).click();await page.getByRole("heading",{name:"Make World definitions available for gameplay",exact:true}).waitFor();
   for(const[family,names]of [["town",["Source North Town","Source South Town"]],["place",["Source market building"]],["shop",["One permanent source Shop"]],["offering",["Synthetic rope"]]]as const){await page.getByLabel("Definition family",{exact:true}).selectOption(family);await page.getByRole("link",{name:"Town Builder",exact:true}).waitFor();await writeFile("artifacts/atlas-v2/pass-1d-browser-"+family+"-diagnostic.json",JSON.stringify({data:await(await context.request.get(base+"/api/worlds/"+continuity.worldId+"/gameplay?family="+family)).json(),labels:await page.locator("label").allTextContents(),errors},null,2));for(const name of names)await page.getByRole("checkbox",{name:new RegExp(name)}).check();}
   await page.getByRole("button",{name:"Review gameplay materialization",exact:true}).click();await page.getByRole("heading",{name:"Reviewed gameplay changes",exact:true}).waitFor();await page.getByText("One permanent source Shop: initial Shop funds 75 Credits.",{exact:true}).waitFor();await page.getByText("Synthetic rope: 8 initial units.",{exact:true}).waitFor();await page.screenshot({path:"artifacts/atlas-v2/pass-1d-browser-gameplay-preview.png",fullPage:true});
   await page.getByRole("checkbox",{name:/I reviewed the exact definitions/}).check();await page.getByRole("button",{name:"Confirm gameplay materialization",exact:true}).click();await page.getByRole("status").filter({hasText:"Gameplay mappings confirmed:"}).waitFor();
   assert.equal((await fixture.pool.query("select count(*)::int n from shop where campaign_id=$1 and balance_credits=75 and storefront_state='closed'",[continuity.campaignId])).rows[0].n,1);assert.equal((await fixture.pool.query("select count(*)::int n from town_shop_membership where campaign_id=$1",[continuity.campaignId])).rows[0].n,2);
   const denied=await context.request.get(`${base}/api/worlds/${privateOtherWorld}`);assert.equal(denied.status(),404);assert.equal((await denied.text()).includes("Campaign A modified"),false);
   await page.goto(`${base}/worlds`);await page.getByRole("button",{name:"Campaign Worlds",exact:true}).click();await page.getByRole("link",{name:"Open Independent god-b",exact:true}).waitFor();assert.equal(await page.getByRole("link",{name:"Open Atlas V2 complete definition source",exact:true}).count(),0);
   assert.deepEqual(errors,[]);groups.push("actual reviewed gameplay UI creates existing runtime Towns/Place/Shop/stock with shared entrances, shows its initial money/stock explicitly, preserves private Campaign boundaries and lists Campaign Worlds separately");
  }finally{await context.close();}
 });return groups;
}
