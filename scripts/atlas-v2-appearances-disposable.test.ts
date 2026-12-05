import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { emptyMap, type MapDocument } from "../src/features/map-rendering/map-document";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";
import { withAtlasV2Browser } from "./atlas-v2-owned-browser";
import { chooseTile, clickCell, ready, saveMap } from "./atlas-v2-native-map-actions";

const owner = "appearance-owner";
const ownerUsername = "appearancefixture";
const recipients = ["appearance-campaign-a", "appearance-campaign-b"];
const evidence = "artifacts/atlas-v2-major-pass-5";

async function main() {
  await withAtlasV2Database(async fixture => {
    const { pool } = fixture;
    for (const actor of [owner, ...recipients]) {
      await pool.query('insert into "user"(id,name,email,username) values($1,$1,$2,$3)', [actor, `${actor}@example.invalid`, actor === owner ? ownerUsername : actor]);
      await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')", [actor]);
      await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())", [`session-${actor}`, actor]);
    }
    const password = "Owned-Appearance-Browser-Only!";
    await pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) values('appearance-password','local:credential',$1,'credential',$1,$2,now())", [owner,await hashPassword(password)]);
    const worlds = await import("../src/features/worlds/world-service");
    const maps = await import("../src/features/worlds/pixel-map-service");
    const entrances = await import("../src/features/worlds/pixel-map-transitions");
    const connections = await import("../src/features/worlds/pixel-map-connections");
    const appearances = await import("../src/features/worlds/pixel-map-appearances");
    const { worldContentHash } = await import("../src/features/worlds/world-continuity-codec");
    const { withWorldRequestAuthority } = await import("../src/features/worlds/world-authorization-context");
    const as = <T,>(actor: string, work: () => Promise<T>) => withWorldRequestAuthority({
      userId: actor, sessionId: `session-${actor}`, proof: null, review: false, operationId: randomUUID(), reads: new Map(),
    }, work);
    const worldId = await worlds.createWorld(owner, { name: "Briarport in two eras" });
    const timelineId = (await worlds.getWorld(owner, worldId)).selectedTimeline.id;
    const eraId = await worlds.changeHistory(owner, worldId, {
      action: "save", entity: "era", timelineId, draft: { name: "Founding era", startYear: 0, endYear: 80 },
    }) as string;
    const dated = (title: string, year: number, visibility: "ordinary" | "protected") => worlds.changeHistory(owner, worldId, {
      action: "save", entity: "entry", timelineId,
      draft: { title, account: "A saved account in the original timeline.", visibility, time: { version: 1, scale: "world-year", kind: "known", year },
        accuracy: "established", narrative: "recorded", eraIds: [] },
    });
    const entryId = await dated("The harbour expands", 143, "ordinary") as string;
    const secretEntry = await dated("Private history", 173, "protected") as string;
    const locationId = randomUUID(), buildingId = randomUUID();
    const base = emptyMap(randomUUID(), "settlement", 64, 64);
    base.calibration = { unit: "ft", x: 3, y: 3 };
    const chunk = { version: 1, runs: [[0, 3, { artwork: "starter", frame: 5 }]], mechanics: {} };
    const hash = worldContentHash(chunk);
    base.chunks[`${base.layers[0].id}:0:0`] = hash;
    const create = (mapId: string, name: string, document: MapDocument, bodies: Record<string, unknown> = {}) =>
      maps.changePixelMap(owner, worldId, { action: "create", requestId: randomUUID(), mapId, name, description: "", geographyId: null, protected: false, document, bodies });
    await create(locationId, "Briarport", base, { [hash]: chunk });
    const building = emptyMap(randomUUID(), "building", 24, 24);
    building.parent = { mapId: locationId, anchor: { kind: "point", x: 12, y: 10 } };
    building.level = { rootId: buildingId, order: 0, reference: { x: 2, y: 2 } };
    await create(buildingId, "Harbour office", building);
    const entrance = { action: "create", id: randomUUID(), requestId: randomUUID(), name: "Office door", classification: "Door", source: { mapId: locationId, x: 10, y: 9 }, destination: { mapId: buildingId, x: 6, y: 8 }, reciprocal: true, protected: false };
    await entrances.changeMapTransition(owner, worldId, entrance);
    const originalHistory = (await pool.query("select * from world_pixel_map_version order by map_id,revision")).rows;
    const command = (name: string, link: { eraId?: string; entryId?: string } = {}, sourceMapId: string = locationId, sourceRevision = 1) => ({
      action: "create", requestId: randomUUID(), mapId: randomUUID(), locationId, timelineId, sourceMapId, sourceRevision,
      name, description: `${name} at Briarport`, eraId: link.eraId ?? null, entryId: link.entryId ?? null,
    });
    const founding = command("Founding port", { eraId });
    await assert.rejects(maps.changePixelMapAppearance(owner, worldId, founding), /reviewed Atlas database update/);
    await fixture.migrateCurrent();
    assert.deepEqual((await pool.query("select * from world_pixel_map_version order by map_id,revision")).rows, originalHistory);
    const first = await maps.changePixelMapAppearance(owner, worldId, founding);
    assert.deepEqual(await maps.changePixelMapAppearance(owner, worldId, founding), first);
    await assert.rejects(maps.changePixelMapAppearance(owner, worldId, { ...founding, name: "Changed request" }), /different original details/);
    const expanded = command("Expanded port", { entryId }, first.id);
    const night = command("Briarport at night");
    const secret = command("Withheld appearance", { entryId: secretEntry });
    for (const input of [expanded, night, secret]) await maps.changePixelMapAppearance(owner, worldId, input);
    const counts = (await pool.query("select count(*)::int n from world_pixel_chunk")).rows[0].n;
    assert.equal(counts, 1, "Unchanged sparse chunk bodies are shared");
    const foundingMap = await maps.getPixelMap(owner, worldId, first.id, 1);
    assert.deepEqual(foundingMap.document, base);
    assert.deepEqual((await connections.pixelMapConnections(owner, worldId, first.id)).children.map(row => row.id), [buildingId]);
    assert.equal((await entrances.getMapTransitions(owner, worldId, first.id, false, false)).records[0].id, entrance.id);
    assert.deepEqual((await maps.listPixelMaps(owner, worldId)).records.map(row => row.name).sort(), ["Briarport", "Harbour office"]);
    await assert.rejects(maps.getPixelMap(owner, worldId, secret.mapId, undefined, true), /unavailable/);
    assert.ok(!(await appearances.listPixelMapAppearances(owner, worldId, locationId, timelineId, true)).appearances.some(row => row.id === secret.mapId));
    const forgedParent = { ...building, parent: { mapId: night.mapId, anchor: { kind: "point" as const, x: 1, y: 1 } } };
    delete forgedParent.level;
    await assert.rejects(create(randomUUID(), "Forged dependent location", forgedParent), /stable location/);
    await assert.rejects(entrances.changeMapTransition(owner, worldId, { ...entrance, id: randomUUID(), requestId: randomUUID(), source: { ...entrance.source, mapId: night.mapId } }), /stable map/);
    async function changeAppearance(actor: string, scope: string, id: string, background: number) {
      const current = await maps.getPixelMap(actor, scope, id);
      const document = { ...current.document, layers: current.document.layers.map(layer => ({ ...layer, background: { artwork: "starter", frame: background } })) };
      return maps.changePixelMap(actor, scope, {
        action: "save", requestId: randomUUID(), mapId: id, revision: current.revision,
        name: current.name, description: current.description, geographyId: null, protected: false, document, bodies: {},
      });
    }
    await changeAppearance(owner, worldId, expanded.mapId, 3);
    await changeAppearance(owner, worldId, night.mapId, 5);
    assert.equal((await maps.getPixelMap(owner, worldId, night.mapId)).document.layers[0].background?.frame, 5);
    assert.deepEqual((await maps.getPixelMap(owner, worldId, night.mapId, 1)).document, base);
    assert.deepEqual((await maps.getPixelMap(owner, worldId, expanded.mapId, 1)).document, base);
    assert.equal((await maps.getPixelMap(owner, worldId, expanded.mapId)).document.layers[0].background?.frame, 3);
    assert.deepEqual((await maps.getPixelMap(owner, worldId, locationId)).document, base);
    const activate = { action: "activate", requestId: randomUUID(), locationId, timelineId, mapId: expanded.mapId, revision: 2, expectedMapId: locationId };
    await maps.changePixelMapAppearance(owner, worldId, activate);
    await assert.rejects(maps.changePixelMapAppearance(owner, worldId, { ...activate, requestId: randomUUID() }), /active appearance changed/);

    const releases = await import("../src/features/worlds/world-source-release-service");
    const usage = await import("../src/features/worlds/world-usage-service");
    const continuity = await import("../src/features/worlds/world-continuity-service");
    const release = await as(owner, () => releases.createSourceRelease(owner, { requestId: randomUUID(), worldId, timelineId, scope: "ordinary", published: true, confirm: true }));
    const copies = [];
    for (const actor of recipients) {
      await as(owner, () => usage.changeWorldUsageGrant(owner, worldId, { requestId: randomUUID(), username: actor, revision: 0, state: "active", note: "Owned appearance isolation fixture" }));
      const campaignId = (await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id) values($1,150,100,50,25,100,0,'Credits','Assigned',0,$1) returning id", [actor])).rows[0].id;
      const preview = await as(actor, () => continuity.previewWorldContinuity(actor, { campaignId, config: { worldId, timelineId, releaseId: release.id, name: actor, classification: "independent" } }));
      assert.equal(preview.blocked, false);
      const copy = await as(actor, () => continuity.initializeWorldContinuity(actor, { campaignId, previewId: preview.id, requestId: randomUUID(), confirm: true }));
      const records = (await maps.listPixelMaps(actor, copy.worldId)).records;
      assert.equal(records.length, 2);
      const localLocation = records.find(row => row.name === "Briarport")!.id;
      const localTimeline = (await worlds.getWorld(actor, copy.worldId)).selectedTimeline.id;
      const retained = await appearances.listPixelMapAppearances(actor, copy.worldId, localLocation, localTimeline);
      assert.equal(retained.activeId, localLocation);
      assert.equal(retained.appearances.length, 4);
      const localEra = retained.appearances.find(row => row.name === "Founding port")!;
      const localExpanded = retained.appearances.find(row => row.name === "Expanded port")!;
      assert.ok(localEra.eraId && localEra.eraId !== eraId);
      assert.ok(localExpanded.entryId && localExpanded.entryId !== entryId);
      assert.notEqual(localExpanded.id, expanded.mapId);
      assert.equal((await connections.pixelMapConnections(actor, copy.worldId, localExpanded.id)).children[0].name, "Harbour office");
      copies.push({ actor, worldId: copy.worldId, appearanceId: localExpanded.id });
    }
    const [a, b] = copies;
    const beforeA = await maps.getPixelMap(a.actor, a.worldId, a.appearanceId);
    const beforeB = await maps.getPixelMap(b.actor, b.worldId, b.appearanceId);
    await changeAppearance(a.actor, a.worldId, a.appearanceId, 8);
    assert.deepEqual((await maps.getPixelMap(a.actor, a.worldId, a.appearanceId, beforeA.revision)).document, beforeA.document);
    assert.deepEqual(await maps.getPixelMap(b.actor, b.worldId, b.appearanceId), beforeB);
    assert.equal((await maps.getPixelMap(owner, worldId, expanded.mapId)).document.layers[0].background?.frame, 3);
    await changeAppearance(owner,worldId,expanded.mapId,6);
    const sourceUpdate=await as(owner,()=>releases.createSourceRelease(owner,{requestId:randomUUID(),worldId,timelineId,scope:"ordinary",published:true,confirm:true}));
    const updates=await import("../src/features/worlds/world-continuity-update-service");
    const collaboration=await import("../src/features/worlds/world-collaboration-service");
    const proof={clientId:randomUUID(),token:randomBytes(32).toString("hex"),fence:0};
    const asEditor=<T,>(work:()=>Promise<T>)=>withWorldRequestAuthority({
      userId:a.actor,sessionId:`session-${a.actor}`,proof,review:false,operationId:randomUUID(),reads:new Map(),
    },work);
    const control=await asEditor(()=>collaboration.changeWorldCollaboration(a.actor,a.worldId,{action:"acquire-control",requestId:randomUUID(),proof}));
    proof.fence=control.access.editor.fence!;
    const decision={unitKey:`pixel-map:${expanded.mapId}`,decision:"import",replaceConflict:false,unlinkRelationships:false};
    const rejected=await asEditor(()=>updates.previewSourceUpdates(a.actor,a.worldId,{releaseId:sourceUpdate.id,decisions:[decision]}));
    assert.ok(rejected.issues.some(issue=>issue.includes("replacement")));
    const allowed=await asEditor(()=>updates.previewSourceUpdates(a.actor,a.worldId,{releaseId:sourceUpdate.id,decisions:[{...decision,replaceConflict:true}]}));
    assert.deepEqual(allowed.issues,[]);
    const apply={requestId:randomUUID(),previewId:allowed.id,confirm:true};
    assert.deepEqual(await asEditor(()=>updates.applySourceUpdates(a.actor,a.worldId,apply)),await asEditor(()=>updates.applySourceUpdates(a.actor,a.worldId,apply)));
    assert.equal((await maps.getPixelMap(a.actor,a.worldId,a.appearanceId)).document.layers[0].background?.frame,6);
    assert.deepEqual(await maps.getPixelMap(b.actor,b.worldId,b.appearanceId),beforeB);
    assert.deepEqual((await maps.getPixelMap(a.actor,a.worldId,a.appearanceId,beforeA.revision)).document,beforeA.document);
    await maps.changePixelMap(owner, worldId, { action: "archive", requestId: randomUUID(), mapId: expanded.mapId, revision: 3 });
    const archived = await appearances.listPixelMapAppearances(owner, worldId, locationId, timelineId);
    assert.equal(archived.activeId, locationId);
    assert.equal(archived.appearances.find(row => row.id === expanded.mapId)?.archived, true);
    assert.deepEqual((await maps.getPixelMap(owner, worldId, expanded.mapId, 1)).document, base);
    await mkdir(evidence, { recursive: true });
    if (process.argv.includes("--browser")) await withAtlasV2Browser(fixture.root, fixture.databaseUrl, async (browser, baseUrl) => {
      const { changeTimeline } = await import("../src/features/worlds/branching-history-service");
      const primary = (await worlds.getWorld(owner, worldId)).selectedTimeline;
      const alternate = await changeTimeline(owner, worldId, {
        action: "create", parentRevision: primary.revision,
        draft: { parentId: timelineId, divergenceYear: 120, name: "Harbour planning timeline", description: "", explanation: "Keep the port plan separate from the primary history." },
      });
      const datingSystemId=await worlds.changeChronology(owner,worldId,{action:"save",draft:{
        name:"Harbour reckoning",origin:"Counted from the first quay.",epochYear:30,numbering:"no-year-zero",beforeLabel:"BQ",afterLabel:"AQ",
      }});
      const accountId=await worlds.changeHistory(owner,worldId,{
        action:"save",entity:"entry",timelineId:alternate,draft:{
          title:"Guide's memory of the flood",account:"A disputed report of the first reopened quay.",time:{version:1,scale:"world-year",kind:"approximate",year:145},
          accuracy:"disputed",narrative:"recorded",datingSystemId,datingSystemRevision:1,
        },
      });
      const placeId=randomUUID();
      await pool.query("insert into world_geography(id,world_id,name,kind,context) values($1,$2,'Saved harbour location','location','settlement')",[placeId,worldId]);
      const history=await import("../src/features/worlds/history-index-service");
      const sourceAccount=await history.historyEntry(owner,worldId,alternate,accountId);
      assert.equal(sourceAccount.sourceDating?.revision,1);
      const witnessName="Quay in the guide's account";
      const witness=await maps.changePixelMapAppearance(owner,worldId,{
        ...command(witnessName,{entryId:accountId}),timelineId:alternate,
      });
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        const login = await context.request.post(`${baseUrl}/api/auth/sign-in/username`, { headers: { Origin: baseUrl }, data: { username: ownerUsername, password } });
        assert.equal(login.status(), 200, await login.text());
        await page.goto(`${baseUrl}/worlds/${worldId}?tab=atlas&pixelMap=${locationId}`);
        await page.getByText("You are editing", { exact: true }).waitFor();
        await page.getByRole("region", { name: "Map canvas: Briarport", exact: true }).waitFor();
        await ready(page);
        const appearanceMenu = page.locator("summary").filter({ hasText: /^Map appearances$/ });
        await appearanceMenu.click();
        await page.getByLabel("Open appearance", { exact: true }).selectOption(night.mapId);
        await page.getByRole("region", { name: "Map canvas: Briarport at night", exact: true }).waitFor();
        await ready(page);
        await page.screenshot({ path: `${evidence}/5a-saved-night-appearance.png` });
        await page.getByLabel("Open appearance", { exact: true }).selectOption(locationId);
        await page.getByRole("region", { name: "Map canvas: Briarport", exact: true }).waitFor();
        await page.getByText("Create an appearance", { exact: true }).click();
        await page.getByLabel("Appearance name", { exact: true }).fill("Briarport after the flood");
        await page.getByLabel("Appearance description", { exact: true }).fill("The docks have been rebuilt after the harbour expansion.");
        await page.getByLabel("Era or historical record", { exact: true }).selectOption(entryId);
        await page.getByRole("button", { name: "Create from saved revision", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Briarport after the flood", exact: true }).waitFor();
        await ready(page);
        await chooseTile(page, "Shallow water");
        const brush = page.getByRole("button", { name: "brush", exact: true });
        if (!await brush.isVisible()) await page.getByRole("button", { name: "Browse tools", exact: true }).click();
        await brush.click();
        await clickCell(page, 32, 32);
        await saveMap(page);
        const created = (await pool.query("select id,revision,document from world_pixel_map where name='Briarport after the flood' and world_id=$1", [worldId])).rows[0];
        assert.equal(created.revision, 2);
        assert.notDeepEqual(created.document.chunks, base.chunks);
        await page.getByRole("button", { name: "Make this the active appearance", exact: true }).click();
        await page.getByLabel("Open appearance", { exact: true }).locator("option:checked").filter({ hasText: /active/ }).waitFor({ state: "attached" });
        await page.getByLabel("Compare with", { exact: true }).selectOption(locationId);
        await page.getByRole("button", { name: "Compare saved appearances", exact: true }).click();
        const comparison = page.getByRole("region", { name: "Saved appearance comparison", exact: true });
        await comparison.locator("canvas").nth(1).waitFor();
        assert.equal(await comparison.locator("canvas").count(), 2);
        await comparison.screenshot({ path: `${evidence}/5a-saved-appearance-comparison.png` });
        await page.getByRole("button", { name: "Close comparison", exact: true }).click();
        await page.getByRole("button", { name: "Open Harbour office", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Harbour office", exact: true }).waitFor();
        await page.getByRole("button", { name: "Return to Briarport after the flood", exact: true }).click();
        await page.getByRole("region", { name: "Map canvas: Briarport after the flood", exact: true }).waitFor();
        await page.reload();
        await page.getByRole("region", { name: "Map canvas: Briarport after the flood", exact: true }).waitFor();
        await page.goto(`${baseUrl}/worlds/${worldId}?tab=atlas&pixelMap=${locationId}`);
        await page.getByRole("region", { name: "Map canvas: Briarport after the flood", exact: true }).waitFor();
        await page.goto(`${baseUrl}/worlds/${worldId}?tab=atlas&timeline=${alternate}&atlasTimeline=${alternate}&pixelMap=${created.id}&pixelMapExact=1`);
        await page.getByRole("region", { name: "Map canvas: Briarport after the flood", exact: true }).waitFor();
        await appearanceMenu.click();
        await page.getByText("This saved version is outside this timeline.", { exact: false }).waitFor();
        const openAppearance = page.getByLabel("Open appearance", { exact: true });
        assert.equal(await openAppearance.inputValue(), "");
        assert.equal(await page.getByRole("button", { name: "Make this the active appearance", exact: true }).count(), 0);
        assert.equal(await page.getByText("Create an appearance", { exact: true }).count(), 0);
        await openAppearance.selectOption(locationId);
        await page.getByRole("region", { name: "Map canvas: Briarport", exact: true }).waitFor();
        await page.getByText("Create an appearance", { exact: true }).waitFor();

        await page.goto(`${baseUrl}/worlds/${worldId}?tab=history&timeline=${alternate}&entry=${accountId}`);
        const account=page.getByRole("dialog",{name:"Guide's memory of the flood",exact:true});
        await account.waitFor();
        await account.getByText("Link a World entity or place",{exact:true}).click();
        await account.getByLabel("Related entity",{exact:true}).selectOption(`geography:${placeId}`);
        await account.getByLabel("Event relationship",{exact:true}).fill("Place described by the guide");
        const link=page.waitForResponse(response=>response.request().method()==="POST"&&new URL(response.url()).pathname.endsWith("/milestones"));
        await account.getByRole("button",{name:"Link existing event",exact:true}).click();
        const linked=await link;
        assert.equal(linked.status(),200,await linked.text());
        await account.getByText(/Place described by the guide/).waitFor();
        const linkedAccount=await history.historyEntry(owner,worldId,alternate,accountId);
        assert.equal(linkedAccount.revision,sourceAccount.revision+1);
        assert.deepEqual(linkedAccount.sourceDating,sourceAccount.sourceDating);
        assert.deepEqual(linkedAccount.time,sourceAccount.time);
        assert.equal(linkedAccount.accuracy,"disputed");
        assert.equal((await history.searchHistory(owner,worldId,timelineId,{q:linkedAccount.title})).entries.length,0);
        const discovery=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith("/atlas-discovery"));
        await account.getByText("Find in Atlas",{exact:true}).click();
        const discovered=await discovery;
        assert.ok(discovered.ok(),`Historical map discovery returned HTTP ${discovered.status()}`);
        const witnessLink=account.getByRole("link",{name:`Open ${witnessName} in Atlas`,exact:true});
        await witnessLink.waitFor();
        const target=new URL((await witnessLink.getAttribute("href"))!,page.url());
        assert.equal(target.searchParams.get("pixelMap"),witness.id);
        assert.equal(target.searchParams.get("pixelMapExact"),"1");
        assert.equal(target.searchParams.get("atlasTimeline"),alternate);
        const earlierReader=await context.request.get(`${baseUrl}/api/worlds/${worldId}/atlas-discovery?${new URLSearchParams({
          timeline:alternate,subject:JSON.stringify({kind:"history",id:accountId,versionId:sourceAccount.historyContext?.versionId}),
        })}`);
        assert.ok(earlierReader.ok(),await earlierReader.text());
        assert.deepEqual((await earlierReader.json()).pixelMaps,[]);
        const ordinary=await context.request.get(`${baseUrl}/api/worlds/${worldId}/atlas-discovery?${new URLSearchParams({
          timeline:alternate,knowledge:"ordinary",subject:JSON.stringify({kind:"history",id:accountId}),
        })}`);
        assert.ok(ordinary.ok(),await ordinary.text());
        assert.deepEqual((await ordinary.json()).pixelMaps,[]);
        assert.deepEqual(errors, []);
        const forgery = await context.request.post(`${baseUrl}/api/worlds/${worldId}/pixel-maps?appearances=1`, { data: activate, headers: { Origin: "https://unrelated.invalid" } });
        assert.equal(forgery.status(), 403);
        await account.getByRole("button",{name:"Close historical details",exact:true}).click();
        await account.waitFor({state:"hidden"});
        await page.getByRole("button",{name:"Peoples",exact:true}).click();
        await page.getByLabel("Record family",{exact:true}).selectOption("tradition");
        const addTradition=page.getByRole("button",{name:"Create tradition or practice",exact:true});
        await addTradition.click();
        const workshop=page.getByRole("dialog",{name:"Create tradition or practice",exact:true});
        await workshop.getByRole("textbox",{name:"Name",exact:true}).fill("Harbour lantern walk");
        await workshop.getByRole("button",{name:"Save record",exact:true}).click();
        await workshop.waitFor({state:"hidden"});
        await page.getByRole("article",{name:"World entity details",exact:true}).getByRole("heading",{name:"Harbour lantern walk",exact:true}).waitFor();
        await page.getByRole("button",{name:"Ordinary knowledge preview",exact:true}).click();
        await page.getByRole("button",{name:"Return to author knowledge",exact:true}).waitFor();
        assert.equal(await addTradition.count(),0);
      } catch (error) {
        await page.screenshot({ path: `${evidence}/5a-appearance-native-failure.png`, fullPage: true });
        throw error;
      } finally { await context.close(); }
    });
    const result = { passed: true, unchangedChunkBodies: counts, originalAndCampaigns: copies.length + 1, historyPrivacy: true, retainedRelationships: true, selectiveSourceUpdate: true, nativeBrowser:process.argv.includes("--browser") };
    await writeFile(`${evidence}/5a-appearances-database.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  }, 183);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
