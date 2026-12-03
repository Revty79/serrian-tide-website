import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import type pg from "pg";

export async function advancedMapBrowser(page:Page,pool:pg.Pool,worldId:string,mapId:string){
 await page.getByText("Selections, layers and map size",{exact:true}).click();
 const canvas=()=>page.locator('canvas').first();
 async function point(x:number,y:number,width=64,height=64){await canvas().evaluate(el=>el.scrollIntoView({block:"end"}));const b=await canvas().boundingBox();assert.ok(b);const unit=Math.min(b.width/width,b.height/height)*0.94;return{x:b.x+(b.width-width*unit)/2+(x+0.5)*unit,y:b.y+(b.height-height*unit)/2+(y+0.5)*unit};}
 async function clickCell(x:number,y:number,width=64,height=64){const p=await point(x,y,width,height);await page.mouse.click(p.x,p.y);}
 async function drag(x0:number,y0:number,x1:number,y1:number){const a=await point(x0,y0),b=await point(x1,y1);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:5});await page.mouse.up();}
 async function saved(revision:number){await page.getByRole("status").filter({hasText:`Saved · revision ${revision}`}).waitFor();}
 await page.getByText("Manage layers",{exact:true}).click();await page.getByLabel("Layer name",{exact:true}).fill("Details");await page.getByRole("button",{name:"add layer",exact:true}).click();
 assert.equal(await page.getByRole("combobox",{name:"Active layer",exact:true}).locator("option").count(),2);
 await page.getByRole("button",{name:"Dirt",exact:true}).click();await page.getByRole("button",{name:"brush",exact:true}).click();await drag(12,12,18,18);
 await page.getByRole("button",{name:/^Undo \(/}).click();await page.getByRole("button",{name:/^Redo \(/}).click();
 await page.getByRole("button",{name:"select rectangle",exact:true}).click();await drag(11,11,19,19);await page.getByText("Selection actions",{exact:true}).click();await page.getByRole("button",{name:"copy selection",exact:true}).click();await page.getByRole("button",{name:"paste",exact:true}).click();await clickCell(30,30);
 await page.getByRole("button",{name:"lock layer",exact:true}).click();await page.getByRole("button",{name:"brush",exact:true}).click();await clickCell(5,5);await page.getByRole("alert").filter({hasText:"unlocked layer"}).waitFor();await page.getByRole("button",{name:"lock layer",exact:true}).click();
 await page.getByRole("button",{name:"visibility layer",exact:true}).click();await page.getByRole("button",{name:"visibility layer",exact:true}).click();await page.getByLabel("Layer name",{exact:true}).fill("Detail copy");await page.getByRole("button",{name:"duplicate layer",exact:true}).click();assert.equal(await page.getByRole("combobox",{name:"Active layer",exact:true}).locator("option").count(),3);
 page.once("dialog",dialog=>{void dialog.accept();});await page.getByRole("button",{name:"remove layer",exact:true}).click();
 await page.getByText("Resize map",{exact:true}).click();await page.getByLabel("Proposed width",{exact:true}).fill("72");await page.getByLabel("Proposed height",{exact:true}).fill("72");await page.getByLabel("Resize anchor",{exact:true}).selectOption("center-center");page.once("dialog",dialog=>{assert.match(dialog.message(),/crop 0 artwork cells/);void dialog.accept();});await page.getByRole("button",{name:"Review resize",exact:true}).click();
 await canvas().focus();await page.keyboard.press("Control+z");await page.keyboard.press("Control+Shift+z");await page.getByRole("button",{name:"Save map",exact:true}).click();await saved(4);
 const resized=(await pool.query("select document from world_pixel_map where id=$1",[mapId])).rows[0].document;assert.equal(resized.width,72);assert.equal(resized.height,72);assert.equal(resized.layers.length,2);assert.deepEqual(resized.calibration,{unit:"ft",x:3,y:3});
 await page.getByText("Saved history and checkpoints",{exact:true}).click();await page.getByLabel("Checkpoint label",{exact:true}).fill("Village layout");await page.getByRole("button",{name:"Create checkpoint",exact:true}).click();await page.getByRole("button",{name:"View checkpoint Village layout",exact:true}).waitFor();assert.equal((await pool.query("select count(*)::int n from world_pixel_map_checkpoint where map_id=$1",[mapId])).rows[0].n,1);
 await page.getByRole("button",{name:"View map revision 1",exact:true}).click();await page.getByRole("region",{name:"Read-only historical map preview",exact:true}).waitFor();await page.getByRole("button",{name:"Close historical map preview",exact:true}).click();
 // The server commits; only its acknowledgement is lost. The exact original
 // request must survive reload and retry without creating a sixth revision.
 let dropped=false;await page.route(`**/api/worlds/${worldId}/pixel-maps`,async route=>{if(route.request().method()!=="POST"||dropped){await route.continue();return;}dropped=true;const response=await route.fetch();assert.equal(response.status(),200);await route.abort("connectionreset");});
 await page.getByLabel("Name",{exact:true}).fill("Village with lost acknowledgement");await page.getByRole("button",{name:"Save map",exact:true}).click();await page.getByRole("status").filter({hasText:"Original save retained"}).waitFor();assert.equal((await pool.query("select revision from world_pixel_map where id=$1",[mapId])).rows[0].revision,5);
 page.once("dialog",dialog=>{void dialog.accept();});await page.reload();await page.getByRole("button",{name:/^Recover draft /}).first().waitFor();await page.getByRole("button",{name:/^Recover draft /}).first().click();await page.getByRole("alert").filter({hasText:"database is at 5"}).waitFor();await page.getByRole("button",{name:"Retry original save",exact:true}).click();await saved(5);
 assert.equal((await pool.query("select count(*)::int n from world_pixel_map_version where map_id=$1",[mapId])).rows[0].n,5);assert.equal((await pool.query("select name from world_pixel_map where id=$1",[mapId])).rows[0].name,"Village with lost acknowledgement");
 await page.screenshot({path:"artifacts/atlas-v2/pass-2d-recovery-editor.png",fullPage:true});
 return ["actual browser layer add/duplicate/hide/lock/remove, selection copy/paste, one-stroke undo/redo, anchored resize with exact crop review and persisted geometry", "actual checkpoint/history preview and committed-but-lost acknowledgement survive IndexedDB/reload/exact retry with one immutable database revision"];
}
