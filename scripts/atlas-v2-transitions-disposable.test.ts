import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { emptyMap, type MapDocument } from "../src/features/map-rendering/map-document";
import { bundledArtwork, bundledArtworkPin } from "../src/features/map-rendering/bundled-artwork";
import { withAtlasV2Database } from "./atlas-v2-disposable-fixture";

const owner = "entrance-owner";
const recipients = ["entrance-campaign-a", "entrance-campaign-b"];

async function main(){
  const receipts: string[] = [];
  await withAtlasV2Database(async fixture=>{
    const {pool}=fixture;
    for(const user of [owner,...recipients]){
      await pool.query('insert into "user"(id,name,email,username) values($1,$1,$2,$1)',[user,`${user}@example.invalid`]);
      await pool.query("insert into user_role(user_id,role) values($1,'god'),($1,'player')",[user]);
      await pool.query("insert into session(id,token,user_id,expires_at,updated_at) values($1,$1,$2,(clock_timestamp() at time zone 'UTC')+interval '2 hours',now())",[`session-${user}`,user]);
    }
    const {db}=await import("../src/db");
    const maps=await import("../src/features/worlds/pixel-map-service");
    const entrances=await import("../src/features/worlds/pixel-map-transitions");
    const worlds=await import("../src/features/worlds/world-service");
    const {withWorldRequestAuthority}=await import("../src/features/worlds/world-authorization-context");
    const as=<T,>(userId:string,work:()=>Promise<T>)=>withWorldRequestAuthority({userId,sessionId:`session-${userId}`,proof:null,review:false,operationId:randomUUID(),reads:new Map()},work);
    const worldId=await worlds.createWorld(owner,{name:"Owned connected levels"}),foreign=await worlds.createWorld(owner,{name:"Unrelated World"});
    const rootId=randomUUID(),lowerId=randomUUID(),upperId=randomUUID(),unrelatedId=randomUUID();
    function floor(id:string,order:number){
      const document=emptyMap(randomUUID(),"interior",40,30);
      document.level={rootId,order,reference:{x:2,y:2}};
      if(id!==rootId)document.parent={mapId:rootId,anchor:{kind:"point",x:2,y:2}};
      return document;
    }
    async function createMap(mapId:string,name:string,document:MapDocument,scope=worldId){
      return maps.changePixelMap(owner,scope,{action:"create",requestId:randomUUID(),mapId,name,description:"",geographyId:null,protected:false,document,bodies:{}});
    }
    await createMap(rootId,"Entry floor",floor(rootId,0));
    await createMap(lowerId,"Basement",floor(lowerId,-1));
    await createMap(upperId,"Roof",floor(upperId,2));
    await createMap(unrelatedId,"Foreign entrance target",emptyMap(randomUUID(),"interior",40,30),foreign);
    await assert.rejects(createMap(randomUUID(),"Duplicated level order",floor(randomUUID(),-1)),/floor order is already in use/);
    const forged=floor(lowerId,-2);forged.level!.rootId=unrelatedId;
    await assert.rejects(createMap(randomUUID(),"Mismatched root",forged),/active structure from this World/);
    const stairs={action:"create",id:randomUUID(),requestId:randomUUID(),name:"Public stairs",classification:"Stairs",source:{mapId:rootId,x:10,y:9},destination:{mapId:lowerId,x:12,y:8},reciprocal:true,protected:false};
    await assert.rejects(entrances.changeMapTransition(owner,worldId,stairs),/reviewed Atlas database update/);
    const originalLedger=(await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    const originalHistory=(await pool.query("select * from world_pixel_map_version order by map_id,revision")).rows;
    assert.equal(originalLedger.length,182);
    await fixture.migrateCurrent();
    const ledger=(await pool.query("select * from drizzle.__drizzle_migrations order by id")).rows;
    assert.equal(ledger.length,186);
    assert.deepEqual(ledger.slice(0,182),originalLedger);
    assert.deepEqual((await pool.query("select * from world_pixel_map_version order by map_id,revision")).rows,originalHistory);
    const created=await entrances.changeMapTransition(owner,worldId,stairs);
    assert.deepEqual(await entrances.changeMapTransition(owner,worldId,stairs),created);
    const hidden={...stairs,id:randomUUID(),requestId:randomUUID(),name:"Protected hidden shaft",classification:"Secret shaft",source:{mapId:lowerId,x:5,y:6},destination:{mapId:upperId,x:2,y:2},reciprocal:false,protected:true};
    const ramp={...stairs,id:randomUUID(),requestId:randomUUID(),name:"Public ramp",classification:"Ramp",source:{mapId:upperId,x:2,y:3},destination:{mapId:rootId,x:11,y:9},reciprocal:false};
    await entrances.changeMapTransition(owner,worldId,hidden);
    await entrances.changeMapTransition(owner,worldId,ramp);
    assert.deepEqual((await entrances.getMapTransitions(owner,worldId,lowerId,false,true)).records.map(link=>link.id),[stairs.id]);
    assert.deepEqual((await entrances.getMapTransitions(owner,worldId,rootId,false,true)).records.map(link=>link.id),[stairs.id]);
    assert.equal((await entrances.getMapTransitions(owner,worldId,upperId,false,true)).records[0].id,ramp.id);
    assert.equal((await entrances.getMapTransitions(owner,worldId,lowerId,false,false)).records.length,2);
    await assert.rejects(entrances.changeMapTransition(owner,worldId,{...stairs,id:randomUUID(),requestId:randomUUID(),destination:{mapId:unrelatedId,x:1,y:1}}),/inside active maps in this World/);
    await assert.rejects(entrances.changeMapTransition(owner,worldId,{...stairs,id:randomUUID(),requestId:randomUUID(),destination:{...stairs.destination,x:40}}),/inside active maps/);
    await assert.rejects(pool.query("update world_pixel_transition set target_x=400,revision=revision+1 where id=$1",[stairs.id]),/same World/);
    await assert.rejects(pool.query("update world_pixel_transition_version set snapshot='{}' where transition_id=$1",[stairs.id]),/immutable/i);
    await assert.rejects(maps.changePixelMap(owner,worldId,{action:"archive",requestId:randomUUID(),mapId:lowerId,revision:1}),/affected entrances/);
    const edit={...stairs,action:"edit",requestId:randomUUID(),revision:1,destination:{...stairs.destination,x:16}};
    await entrances.changeMapTransition(owner,worldId,edit);
    const archive={action:"archive",id:stairs.id,requestId:randomUUID(),revision:2};
    await entrances.changeMapTransition(owner,worldId,archive);
    assert.equal((await maps.getPixelMap(owner,worldId,lowerId)).archived,false);
    await entrances.changeMapTransition(owner,worldId,{...archive,action:"restore",revision:3,requestId:randomUUID()});
    const versions=(await pool.query("select revision,snapshot->>'target_x' x,snapshot->>'archived_at' archived from world_pixel_transition_version where transition_id=$1 order by revision",[stairs.id])).rows;
    assert.deepEqual(versions.map(row=>[row.revision,row.x,!!row.archived]),[[1,"12",false],[2,"16",false],[3,"16",true],[4,"16",false]]);
    receipts.push("The 182-to-186 upgrade preserves existing map history. Two-way and one-way travel loops use exact endpoints. Forged positions/Worlds, duplicate level order, immutable history edits and unsafe map archive are rejected. Entrance archive and restore preserve both maps.");

    const releases=await import("../src/features/worlds/world-source-release-service");
    const usage=await import("../src/features/worlds/world-usage-service");
    const continuity=await import("../src/features/worlds/world-continuity-service");
    const timelineId=(await worlds.getWorld(owner,worldId)).selectedTimeline.id;
    const released=await as(owner,()=>releases.createSourceRelease(owner,{requestId:randomUUID(),worldId,timelineId,scope:"ordinary",published:true,confirm:true}));
    const contents=await db.transaction(tx=>releases.sourceReleaseRows(tx,released.id));
    assert.deepEqual(contents.filter(row=>row.tableName==="world_pixel_transition").map(row=>row.payload.name).sort(),["Public ramp","Public stairs"]);
    assert.ok(!JSON.stringify(contents).includes(hidden.name));
    const copies: { actor:string; worldId:string; rootId:string; lowerId:string; stairsId:string }[]=[];
    for(const actor of recipients){
      await as(owner,()=>usage.changeWorldUsageGrant(owner,worldId,{requestId:randomUUID(),username:actor,revision:0,state:"active",note:"Owned entrance isolation"}));
      const campaignId=(await pool.query("insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,assigned_fate_points,created_by_user_id) values($1,150,100,50,25,100,0,'Credits','Assigned',0,$2) returning id",[actor,actor])).rows[0].id;
      const preview=await as(actor,()=>continuity.previewWorldContinuity(actor,{campaignId,config:{worldId,timelineId,releaseId:released.id,name:`Owned copy ${actor}`,classification:"independent"}}));
      assert.equal(preview.blocked,false);
      const copied=await as(actor,()=>continuity.initializeWorldContinuity(actor,{campaignId,previewId:preview.id,requestId:randomUUID(),confirm:true}));
      const records=(await maps.listPixelMaps(actor,copied.worldId)).records;
      const root=records.find(map=>map.name==="Entry floor")!,lower=records.find(map=>map.name==="Basement")!;
      assert.notEqual(root.id,rootId);assert.notEqual(lower.id,lowerId);
      const planned=(await maps.getPixelMap(actor,copied.worldId,lower.id)).document;
      assert.equal(planned.parent?.mapId,root.id);assert.equal(planned.level?.rootId,root.id);assert.equal(planned.level?.order,-1);
      const links=await entrances.getMapTransitions(actor,copied.worldId,root.id,false,false);
      const stair=links.records.find(link=>link.name===stairs.name)!;
      assert.notEqual(stair.id,stairs.id);assert.equal(stair.destination.mapId,lower.id);assert.equal(stair.destination.x,16);
      copies.push({actor,worldId:copied.worldId,rootId:root.id,lowerId:lower.id,stairsId:stair.id});
    }
    const [first,second]=copies;
    assert.notEqual(first.rootId,second.rootId);assert.notEqual(first.stairsId,second.stairsId);
    await entrances.changeMapTransition(first.actor,first.worldId,{...edit,id:first.stairsId,requestId:randomUUID(),revision:4,source:{...stairs.source,mapId:first.rootId},destination:{...stairs.destination,mapId:first.lowerId,x:18}});
    assert.equal((await entrances.getMapTransitions(second.actor,second.worldId,second.rootId,false,true)).records[0].destination.x,16);
    assert.equal((await entrances.getMapTransitions(owner,worldId,rootId,false,true)).records[0].destination.x,16);
    receipts.push("Ordinary source capture excludes the hidden shaft. Two Campaign continuities remap the floor root, both entrance endpoints and logical coordinates. Editing Campaign A's entrance leaves the original and Campaign B exact.");

    const originPort=randomUUID(),destinationPort=randomUUID(),shipId=randomUUID(),deckId=randomUUID(),holdId=randomUUID();
    const originDocument=emptyMap(randomUUID(),"regional",90,80),destinationDocument=emptyMap(randomUUID(),"regional",90,80);
    const ships=bundledArtwork.find(pack=>pack.slug==="mobile")!;
    originDocument.artwork.push(bundledArtworkPin(ships));
    originDocument.structuresVersion=1;
    originDocument.objects.push({id:shipId,layer:originDocument.layers[0].id,tile:{artwork:ships.asset.id,frame:0},x:20,y:20,width:3,height:7,anchorX:.5,anchorY:.5,turn:0,mirrorX:false,mirrorY:false,placementVersion:2,mechanics:{},structure:{name:"Windward",description:"A two-deck sailing ship",classification:"Sailing ship",mobile:true,protected:false,townId:null,placeId:null,shopId:null,geographyId:null,interior:{id:deckId,name:"Windward deck"}}});
    await createMap(originPort,"Dawn Port",originDocument);
    await createMap(destinationPort,"West Port",destinationDocument);
    const deckDocument=emptyMap(randomUUID(),"mobile",40,28),holdDocument=emptyMap(randomUUID(),"mobile",36,22);
    deckDocument.parent={mapId:originPort,anchor:{kind:"object",id:shipId}};
    deckDocument.level={rootId:deckId,order:0,reference:{x:0,y:0}};
    holdDocument.parent={mapId:deckId,anchor:{kind:"point",x:2,y:3}};
    holdDocument.level={rootId:deckId,order:-1,reference:{x:3,y:3}};
    await createMap(deckId,"Windward deck",deckDocument);
    await createMap(holdId,"Windward hold",holdDocument);
    const gangway={...stairs,id:randomUUID(),requestId:randomUUID(),name:"Windward gangway",classification:"Gangway",source:{mapId:originPort,x:20,y:19},destination:{mapId:deckId,x:4,y:5}};
    await entrances.changeMapTransition(owner,worldId,gangway);
    const relocate={action:"relocate-structure",requestId:randomUUID(),mapId:originPort,revision:1,objectId:shipId,targetMapId:destinationPort,targetRevision:1,targetLayer:destinationDocument.layers[0].id,x:40,y:30};
    await assert.rejects(maps.changePixelMap(owner,worldId,{...relocate,requestId:randomUUID(),targetRevision:2}),/destination changed/);
    await assert.rejects(maps.changePixelMap(owner,worldId,{...relocate,requestId:randomUUID(),x:89,y:79}),/full footprint/);
    await assert.rejects(maps.changePixelMap(owner,worldId,{...relocate,requestId:randomUUID(),targetMapId:unrelatedId}),/destination changed/);
    const relocation=await maps.changePixelMap(owner,worldId,relocate);
    assert.deepEqual(await maps.changePixelMap(owner,worldId,relocate),relocation);
    assert.deepEqual(relocation,{id:destinationPort,kind:"pixel-map",revision:2});
    assert.deepEqual((await maps.getPixelMap(owner,worldId,originPort)).document.objects,[]);
    const afterMove=await maps.getPixelMap(owner,worldId,destinationPort);
    assert.deepEqual(afterMove.document.objects,[{...originDocument.objects[0],x:40,y:30,layer:destinationDocument.layers[0].id}]);
    assert.ok(afterMove.document.artwork.some(pin=>pin.id===ships.asset.id&&pin.version===ships.asset.version));
    assert.deepEqual((await maps.getPixelMap(owner,worldId,deckId)).document.parent,{mapId:destinationPort,anchor:{kind:"object",id:shipId}});
    assert.deepEqual((await maps.getPixelMap(owner,worldId,holdId)).document,holdDocument);
    assert.deepEqual((await maps.getPixelMap(owner,worldId,originPort,1)).document,originDocument);
    const movedGangway=(await entrances.getMapTransitions(owner,worldId,deckId,false,false)).records[0];
    assert.deepEqual(movedGangway.source,{mapId:destinationPort,name:"West Port",x:40,y:29});
    assert.deepEqual(movedGangway.destination,{...gangway.destination,name:"Windward deck"});
    assert.deepEqual((await pool.query("select revision,snapshot->>'source_map_id' map_id from world_pixel_transition_version where transition_id=$1 order by revision",[gangway.id])).rows,[{revision:1,map_id:originPort},{revision:2,map_id:destinationPort}]);
    const bypass=structuredClone(afterMove.document);bypass.objects[0].x=50;
    await assert.rejects(maps.changePixelMap(owner,worldId,{action:"save",requestId:randomUUID(),mapId:destinationPort,revision:2,name:"West Port",description:"",geographyId:null,protected:false,document:bypass,bodies:{}}),/Relocate mobile structure/);
    const intraPort={...relocate,requestId:randomUUID(),mapId:destinationPort,revision:2,targetRevision:2,x:50,y:38};
    assert.deepEqual(await maps.changePixelMap(owner,worldId,intraPort),{id:destinationPort,kind:"pixel-map",revision:3});
    const samePortGangway=(await entrances.getMapTransitions(owner,worldId,deckId,false,false)).records[0];
    assert.deepEqual(samePortGangway.source,{mapId:destinationPort,name:"West Port",x:50,y:37});
    assert.equal((await maps.getPixelMap(owner,worldId,deckId)).revision,2);
    receipts.push("Cross-map ship relocation retains the exterior identity, exact artwork pin, two deck documents and gangway identity. The attached embarkation cell follows the ship. Prior revisions survive, exact replay is idempotent, and stale, cross-World and clipped moves refuse.");
  },181);
  await mkdir("artifacts/atlas-v2-major-pass-4",{recursive:true});
  await writeFile("artifacts/atlas-v2-major-pass-4/map-entrance-database-results.json",JSON.stringify({passed:true,receipts},null,2));
  console.log(JSON.stringify({passed:true,receipts},null,2));
}

main().catch(error=>{console.error(error);process.exitCode=1;});
