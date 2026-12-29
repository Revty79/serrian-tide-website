import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile, writeFile} from "node:fs/promises";
import path from "node:path";
import type {BrowserContext} from "playwright-core";
import type {RestorationHarness} from "./atlas-convergence-journey";

export async function retirementJourney(h: RestorationHarness) {
  const {base, pool, retained: r, contexts, checkout, dist, out} = h;
  const main = `${base}/convergence/god/run-active?campaign=${r.campaignId}&session=${r.sessionId}&scene=${r.sceneId}&encounter=${r.encounterId}&workspace=encounters`;
  const owner = contexts.get("all")!;
  const playerContext = await h.browser.newContext({viewport:{width:1440,height:1000}});
  const response = await playerContext.request.post(`${base}/api/auth/sign-in/email`, {headers:{Origin:base},data:{email:`${r.playerId}@example.invalid`,password:"Restoration-Owned-Fixture-Only!"}});
  assert.equal(response.status(),200,await response.text()); contexts.set("retained-player",playerContext);
  const page = await owner.newPage(), player = await playerContext.newPage();
  try {
    await page.goto(main);
    await page.getByRole("heading",{name:"Combat — Coming Soon",exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:/Initialize Initiative|Advance Step|Resume Combat|Start Combat|Force.End Combat/}).count(),0);
    const play = `${base}/convergence/play?campaign=${r.campaignId}&character=${r.heroId}`;
    await player.goto(play); await player.getByRole("region",{name:"Combat Coming Soon",exact:true}).waitFor();
    assert.match(await player.locator("main").innerText(),/unfinished legacy combat/);
    await player.goto(`${play}&combat=${r.encounterId}`); await player.getByRole("link",{name:"Back to Player gameplay",exact:true}).waitFor();
    assert.equal(await player.getByRole("link",{name:"Back to preparation",exact:true}).count(),0);
    h.complete("active and interrupted legacy combat shows Coming Soon for owner/multi-role and exact Player, with context-preserving noncombat return links");

    const manifestPath = path.join(checkout,dist,h.production ? "server" : "dev/server","server-reference-manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath,"utf8")) as {node:Record<string,{exportedName?:string;filename?:string;workers:Record<string,unknown>}>};
    const inventory = JSON.parse(await readFile("src/features/convergence/combat-action-surface.json","utf8")) as {modules:{retired:string[]}[]};
    const retired = new Set(inventory.modules.flatMap(entry=>entry.retired));
    const available = Object.entries(manifest.node).filter(([,entry])=>entry.exportedName && retired.has(entry.exportedName));
    assert.ok(available.length > 0,"Compiled retained action surface was not inspected");
    const refusals:{name:string;actor:string;status:number}[]=[];
    async function action(context:BrowserContext,id:string,args:unknown[],url=main) {
      return context.request.post(url,{headers:{Origin:base,"Next-Action":id,"Content-Type":"text/plain;charset=UTF-8"},data:JSON.stringify(args),maxRedirects:0});
    }
    for(const [id,entry] of available) for(const actor of ["all","god","player","admin","roleless","anonymous"]) {
      const result = await action(contexts.get(actor)!,id,[]);
      const body = await result.text();
      if (actor === "anonymous" && [303,401,403].includes(result.status())) { /* authenticated boundary */ }
      else { assert.ok([200,500].includes(result.status())); assert.match(body,/^\w+:E\{/m); if(!h.production) assert.match(body,actor === "anonymous" ? /must be signed in/ : /Coming Soon/); }
      refusals.push({name:entry.exportedName!,actor,status:result.status()});
    }
    h.complete(`actual compiled stale combat Server Actions refuse across six authentication/role states (${refusals.length} HTTP refusals); unmounted bodies are separately exercised by the 180-action test`);

    async function named(name:string,args:unknown[],url=main,context=owner) {
      const entry = Object.entries(manifest.node).find(([,entry])=>entry.exportedName === name);
      assert.ok(entry,`Expected mounted action ${name}`); const result = await action(context,entry[0],args,url);
      const body = await result.text(); assert.ok([200,500].includes(result.status()),`${name}: ${body}`); assert.match(body,/^\w+:E\{/m);
      if(!h.production) assert.match(body,/Coming Soon/);
    }
    await named("startCampaignSessionEncounter",[r.encounterId]);
    await named("completeCampaignSessionEncounter",[r.encounterId]);
    await named("updateCampaignSessionEncounter",[{id:r.encounterId,title:"Forged rewrite",sequenceNumber:1,encounterType:"social",description:"",godNotes:""}]);
    await named("spawnEncounterCreatures",[r.encounterId,{creatureId:r.templateId,quantity:1,joinInitiative:false,idempotencyKey:"retired-spawn-attempt"}]);
    await named("spawnEncounterCreatures",[r.encounterId,{creatureId:r.templateId,quantity:1,joinInitiative:true,idempotencyKey:"retired-init-attempt"}]);
    await named("recordGodRoll",[{sessionId:r.sessionId,purposeKind:"attack"}]);
    await named("recordGodRoll",[{sessionId:r.sessionId,encounterId:r.encounterId,purposeKind:"free"}]);
    const playerUrl = `${play}&tab=equipment`;
    await named("prepareCharacterItemUse",[{sourceCharacterId:r.heroId,itemId:r.weaponId,itemInstanceId:null,targetCharacterId:r.heroId,effectSelections:{}}],playerUrl,playerContext);
    h.complete("mixed lifecycle, type conversion, Creature spawning/Initiative, generic combat Rolls and sheet Item paths cannot mutate unfinished combat");

    await page.goto(main.replace("workspace=encounters","workspace=closeout"));
    await page.getByText("Closeout blocked",{exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Finalize Session",exact:true}).isDisabled(),true);
    h.complete("unfinished combat retains real Session closeout blockers; no forced end, fabricated result or silent completion");

    const saved = JSON.parse(await readFile(path.join(out,"preparation.json"),"utf8"));
    const mapTables=(await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND (tablename='world' OR tablename LIKE 'world_%' OR tablename LIKE 'atlas_%') AND tablename NOT IN ('world_editor_lease','world_access_audit') ORDER BY tablename")).rows.map(row=>String(row.tablename));
    const legacyTables=(await pool.query("SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='campaign_id' AND table_name LIKE 'campaign_session%' ORDER BY table_name")).rows.map(row=>String(row.table_name));
    async function snapshot(tables:string[],campaignId?:number){const result:Record<string,unknown>={};for(const table of tables){assert.match(table,/^[a-zA-Z0-9_]+$/);result[table]=(await pool.query(`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) rows FROM "${table}" t${campaignId===undefined?"":" WHERE campaign_id=$1"}`,campaignId===undefined?[]:[campaignId])).rows[0].rows;}return createHash("sha256").update(JSON.stringify(result)).digest("hex");}
    assert.equal(await snapshot(mapTables),saved.mapSha256);
    assert.equal(await snapshot(legacyTables,r.campaignId),saved.legacySha256);
    await writeFile(path.join(out,"retirement.json"),JSON.stringify({passed:true,refusals,mixedPaths:8,mapRowsExact:true,legacyRowsExact:true,legacyTables:legacyTables.length,oldCombatFinalized:false},null,2));
    h.complete("complete retained map/association and active legacy combat Session/Scene/Encounter/Initiative/action/reaction histories stay byte-equivalent through noncombat play and refusals");
  } finally {await page.close();await player.close();}
}
