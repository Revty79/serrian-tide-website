import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Page, Request } from "playwright-core";
import type { PhaseZeroFixture } from "./phase0-convergence-browser-checks";

/** Called only after the parent creates and guards its disposable cluster. No environment file. */
export async function communicationChecks(f: PhaseZeroFixture) {
  const { db } = await import("../src/db");
  const chat = await import("../src/features/chat/chat-service");
  const scoped = await import("../src/features/chat/scoped-chat-service");
  const { ChatError } = await import("../src/features/chat/chat");
  const { chatLiveHref } = await import("../src/features/chat/chat-home");
  const denied = (error: unknown) => error instanceof ChatError && ["ACCESS_DENIED", "ROOM_UNAVAILABLE", "MESSAGE_UNAVAILABLE", "INVALID_INPUT"].includes(error.code);
  const first = f.fixture.campaignId;
  const second = Number((await f.pool.query(`insert into campaign(name,attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,created_by_user_id)
    select 'Convergence no-session Campaign',attribute_points,skill_points,max_starting_skill,points_to_unlock_next_tier,max_points_in_skill,starting_credit_amount,currency_system,fate_point_method,'retirement-god' from campaign where id=$1 returning id`, [first])).rows[0].id);
  const home1 = { kind: "campaign", campaignId: first } as const, home2 = { kind: "campaign", campaignId: second } as const;
  const commons = { kind: "commons" } as const;
  await f.pool.query("insert into campaign_player(campaign_id,user_id) values($1,'retirement-admin-player')", [second]);
  for (const name of ["peer", "other", "multi"]) {
    const id = `phase0-${name}`;
    await f.pool.query('insert into "user"(id,name,email,email_verified,username,display_username) values($1,$1,$2,true,$1,$1)', [id, `${id}@example.invalid`]);
    await f.pool.query("insert into account(id,issuer,account_id,provider_id,user_id,password,updated_at) select $1,'local:credential',$2,'credential',$2,password,now() from account where user_id='retirement-player'", [`${id}-credential`, id]);
    await f.pool.query("insert into user_role(user_id,role) values($1,'player')", [id]);
    for (const campaignId of name === "multi" ? [first, second] : [name === "peer" ? first : second]) await f.pool.query("insert into campaign_player(campaign_id,user_id) values($1,$2)", [campaignId, id]);
    const context = await f.browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const signIn = () => context.request.post(`${f.base}/api/auth/sign-in/email`, { headers: { Origin: f.base }, data: { email: `${id}@example.invalid`, password: "Tabletop-Retirement-Disposable-Only!" } });
    let response = await signIn();
    for (let n = 0; response.status() === 429 && n < 5; n++) {
      const seconds = Number(response.headers()["retry-after"] ?? 10);
      assert.ok(seconds >= 0 && seconds <= 60);
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 100)); response = await signIn();
    }
    assert.equal(response.status(), 200, await response.text());
    f.contexts.set(name, context);
  }
  const room1 = await db.transaction((tx) => chat.synchronizeCampaignGeneralChatRoomInTransaction(tx, { campaignId: first, campaignName: "Convergence existing Campaign" }));
  const room2 = await db.transaction((tx) => chat.synchronizeCampaignGeneralChatRoomInTransaction(tx, { campaignId: second, campaignName: "Convergence no-session Campaign" }));
  const direct = await chat.getOrCreateDirectConversation("retirement-player", "phase0-peer");
  for (const [slug, author, content, deleted] of [[room1.slug, "retirement-player", "Preserved first Campaign history", false], [room2.slug, "phase0-other", "Preserved second Campaign history", false], [direct.slug, "phase0-peer", "Same Campaign account DM stays private in Commons", false], [room1.slug, "phase0-peer", "Retained removed message content", true]] as const) {
    await f.pool.query(`insert into chat_message(room_id,author_user_id,client_request_id,content,created_at,status,deleted_at,deleted_by_user_id,deletion_reason)
      select id,$2,$3,$4,'2025-01-02 03:04:05',$5::chat_message_status,case when $6 then '2025-01-03'::timestamp else null end,case when $6 then $2 else null end,case when $6 then 'Preserved moderation reason' else '' end from chat_room where slug=$1`, [slug, author, randomUUID(), content, deleted ? "deleted" : "active", deleted]);
  }
  const originalMessages = (await f.pool.query("select id,to_jsonb(m) record from chat_message m order by id")).rows;
  const originalRooms = (await f.pool.query("select id,to_jsonb(r) record from chat_room r order by id")).rows;
  const originalMembers = (await f.pool.query("select room_id,user_id,joined_at from chat_room_member order by room_id,user_id")).rows;
  const secondMessageId = Number((await f.pool.query("select m.id from chat_message m join chat_room r on r.id=m.room_id where r.slug=$1 order by m.id limit 1", [room2.slug])).rows[0].id);
  await assert.rejects(scoped.scopedChatMessage("phase0-multi", home1, { roomSlug: room1.slug, messageId: secondMessageId }), denied);
  await assert.rejects(scoped.scopedChatDelete("phase0-multi", home1, { roomSlug: room1.slug, messageId: secondMessageId }), denied);
  assert.equal(Number((await f.pool.query("select count(*) n from campaign_session where campaign_id=$1", [second])).rows[0].n), 0);
  const community = await scoped.scopedChatDirectory("retirement-player", commons);
  assert.equal(community.campaignRooms.length, 0);
  assert.ok(community.directConversations.some((r) => r.slug === direct.slug));
  const retainedHistory = await scoped.scopedChatHistory("retirement-player", home1, { roomSlug: room1.slug });
  assert.ok(retainedHistory.messages.some((message) => message.deleted && message.content === null && !message.canDelete));
  assert.ok((await scoped.scopedChatHistory("retirement-admin-player", home2, { roomSlug: room2.slug })).messages.length);
  assert.deepEqual((await scoped.scopedChatDirectory("phase0-multi", home1)).campaignRooms.map((r) => r.slug), [room1.slug]);
  for (const userId of ["retirement-admin", "retirement-god", "phase0-other"]) {
    await assert.rejects(scoped.scopedChatHistory(userId, home1, { roomSlug: room1.slug }), denied);
    await assert.rejects(scoped.scopedChatPost(userId, home1, { roomSlug: room1.slug, content: "Must not be written", clientRequestId: randomUUID() }), denied);
  }
  for (const [userId, home, slug] of [["phase0-multi", home1, room2.slug], ["retirement-player", commons, room1.slug], ["phase0-other", commons, direct.slug], ["retirement-player", home1, direct.slug]] as const) {
    await assert.rejects(scoped.scopedChatHistory(userId, home, { roomSlug: slug }), denied);
    await assert.rejects(scoped.scopedChatPost(userId, home, { roomSlug: slug, content: "Must not be written", clientRequestId: randomUUID() }), denied);
  }
  assert.equal(Number((await f.pool.query("select count(*) n from chat_message where content='Must not be written'")).rows[0].n), 0);
  const player = await f.contexts.get("player")!.newPage(), peer = await f.contexts.get("peer")!.newPage();
  const trace: unknown[] = [];
  const cdp = await peer.context().newCDPSession(peer);
  await cdp.send("Network.enable");
  cdp.on("Network.eventSourceMessageReceived", (event) => trace.push({sse:event.eventName,data:event.data}));
  peer.on("console", (message) => trace.push({console:message.type(),text:message.text()}));
  peer.on("pageerror", (error) => trace.push({pageError:error.message}));
  peer.on("requestfailed", (request) => trace.push({failed:request.url(),error:request.failure()}));
  peer.on("response", async (response) => {
    if (response.url().includes("/api/chat/live")) trace.push({live:response.url(),status:response.status()});
    if (response.request().headers()["next-action"]) trace.push({action:response.request().postData(),status:response.status(),result:(await response.text().catch(()=>"")).slice(0,4000)});
  });
  const campaignUrl = (id: number, slug?: string) => `${f.base}/convergence/communication?campaign=${id}${slug ? `&room=${slug}` : ""}`;
  for (const alias of ["chat", "crossroads", "commons"]) {
    await player.goto(`${f.base}/${alias}?room=${room1.slug}`);
    await player.waitForURL((url) => url.pathname === "/convergence/communication" && url.searchParams.get("campaign") === String(first) && url.searchParams.get("room") === room1.slug);
    await player.getByText("Preserved first Campaign history", { exact: true }).waitFor();
  }
  await player.goto(`${f.base}/commons?room=${direct.slug}`);
  await player.getByText("Same Campaign account DM stays private in Commons", { exact: true }).waitFor();
  assert.equal(await player.locator('#chat-campaign-rooms').count(), 0);
  assert.equal(await player.locator('option[value="' + room1.slug + '"]').count(), 0);
  await peer.goto(`${f.base}/commons?room=${direct.slug}`);
  const lastSend = new Map<object, number>();
  const send = async (page: Page, content: string) => {
    const wait = Math.max(0, 1100 - (Date.now() - (lastSend.get(page.context()) ?? 0)));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    await page.getByRole("textbox", { name: /^Message / }).fill(content);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.locator("[data-chat-history]").getByText(content, { exact: true }).waitFor();
    lastSend.set(page.context(), Date.now());
  };
  const dm = `Existing DM live ${randomUUID()}`;
  await send(peer, dm); await player.getByText(dm, { exact: true }).waitFor();
  await player.goto(`${f.base}/commons?room=crossroads`); await peer.goto(`${f.base}/commons?room=crossroads`);
  const global = `Existing global live ${randomUUID()}`;
  await send(player, global); await peer.getByText(global, { exact: true }).waitFor();
  f.complete("explicit Campaign ownership, cross-Campaign service denials, Commons-only global/DM directory and two-account community live delivery");
  await player.goto(campaignUrl(first)); await peer.goto(campaignUrl(first));
  assert.ok(!(await peer.locator("body").innerText()).includes("Retained removed message content"));
  await player.locator('[data-live-status="live"]').waitFor(); await peer.locator('[data-live-status="live"]').waitFor();
  let actionRequest: Request | null = null;
  const campaignMessage = `Campaign live ${randomUUID()}`;
  player.on("request", (request) => { if (request.headers()["next-action"] && request.postData()?.includes(campaignMessage)) actionRequest = request; });
  await send(player, campaignMessage);
  await peer.getByText(campaignMessage, { exact: true }).waitFor().catch(async (error) => {
    await peer.screenshot({path:path.join(f.out,"campaign-delivery-failure.png"),fullPage:true});
    await writeFile(path.join(f.out,"campaign-delivery-failure.json"),JSON.stringify({url:peer.url(),body:await peer.locator("body").innerText(),trace,rows:(await f.pool.query("select id,room_id,content from chat_message order by id desc limit 6")).rows},null,2));
    throw error;
  });
  // Replay the actual framework Server Action with a forged Campaign/room input and the original authenticated session.
  assert.ok(actionRequest);
  const wire = actionRequest as Request;
  const args = JSON.parse(wire.postData()!);
  assert.equal(args[0].kind, "campaign");
  assert.equal(args[1].content, campaignMessage);
  const bad = `Forbidden actual action ${randomUUID()}`;
  const rejection = await f.contexts.get("player")!.request.post(wire.url(), { headers: { "Next-Action": wire.headers()["next-action"], "Content-Type": wire.headers()["content-type"], Origin: f.base }, data: JSON.stringify([home2, { ...args[1], roomSlug: room2.slug, content: bad, clientRequestId: randomUUID() }]) });
  assert.match(await rejection.text(), /ROOM_UNAVAILABLE/);
  assert.equal(Number((await f.pool.query("select count(*) n from chat_message where content=$1", [bad])).rows[0].n), 0);
  await f.contexts.get("peer")!.setOffline(true);
  const reconnect = `Campaign reconnect ${randomUUID()}`;
  await send(player, reconnect); await f.contexts.get("peer")!.setOffline(false);
  await peer.getByText(reconnect, { exact: true }).waitFor({ timeout: 20_000 }).catch(async (error) => {
    await writeFile(path.join(f.out,"campaign-reconnect-failure.json"), JSON.stringify({body:await peer.locator("body").innerText(),trace},null,2)); throw error;
  });
  const terminated = await f.pool.query("select pg_terminate_backend(pid) from pg_stat_activity where datname=current_database() and application_name='serrian-tide-chat-live-sse'");
  assert.ok(terminated.rowCount && terminated.rowCount >= 2);
  await peer.locator('[data-live-status="reconnecting"]').waitFor({timeout:15_000});
  await peer.locator('[data-live-status="live"]').waitFor({timeout:20_000});
  await peer.reload(); await peer.getByText(reconnect, { exact: true }).waitFor();
  f.complete("two Players' Campaign live delivery, forged actual Server Action rejection and offline reconnect/history");
  const other = await f.contexts.get("other")!.newPage();
  await other.goto(`${f.base}/convergence/communication`);
  await other.getByRole("combobox", { name: "Campaign", exact: true }).selectOption(String(second));
  await other.getByRole("button", { name: "Open Campaign Communication", exact: true }).click();
  await other.getByText("Preserved second Campaign history", { exact: true }).waitFor();
  const god = await f.contexts.get("god")!.newPage(); await god.goto(campaignUrl(second));
  const noSession = `No active Session required ${randomUUID()}`;
  await send(god, noSession); await other.getByText(noSession, { exact: true }).waitFor();
  const multi = await f.contexts.get("multi")!.newPage();
  for (const [id, text] of [[first, campaignMessage], [second, noSession]] as const) { await multi.goto(campaignUrl(id)); await multi.getByText(text, { exact: true }).waitFor(); }
  for (const [context, route] of [["admin", campaignUrl(first)], ["other", campaignUrl(first)], ["player", campaignUrl(second)]] as const) assert.equal((await f.contexts.get(context)!.request.get(route)).status(), 404);
  for (const [context, slug, home, status] of [["admin", room1.slug, home1, 404], ["player", room2.slug, home2, 404], ["multi", room2.slug, home1, 403], ["other", direct.slug, commons, 404], ["player", room1.slug, commons, 403]] as const) assert.equal((await f.contexts.get(context)!.request.get(f.base + chatLiveHref(slug, home))).status(), status);
  assert.equal((await f.contexts.get("player")!.request.get(`${f.base}/api/chat/live?room=${room1.slug}&home=campaign&campaign=01`)).status(), 400);
  assert.equal((await f.contexts.get("anonymous")!.request.get(f.base + chatLiveHref(room1.slug, home1))).status(), 401);
  await peer.setViewportSize({width:390,height:844});
  assert.ok(await peer.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await peer.screenshot({path:path.join(f.out,"campaign-chat-phone.png"),fullPage:true});
  await god.screenshot({path:path.join(f.out,"campaign-chat-desktop.png"),fullPage:true});
  assert.ok(await god.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), "Desktop chat and its navigation must fit one viewport after sending");
  assert.ok(await peer.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), "Phone chat and its navigation must fit one viewport");
  const touch = await f.browser.newContext({ viewport:{width:390,height:844},isMobile:true,hasTouch:true,storageState:await f.contexts.get("peer")!.storageState() });
  const touchPage = await touch.newPage(); await touchPage.goto(campaignUrl(first));
  await touchPage.getByRole("textbox",{name:/^Message /}).tap();
  await touch.close();
  // Membership-only revocation: no logout and no revocation notification, proving fresh stream authorization itself.
  await f.pool.query("delete from campaign_player where campaign_id=$1 and user_id='phase0-peer'",[first]);
  const afterRevocation = `After revocation ${randomUUID()}`;
  await send(player, afterRevocation);
  await peer.waitForURL("**/access",{timeout:20_000});
  assert.ok(!(await peer.locator("body").innerText()).includes(afterRevocation));
  await assert.rejects(scoped.scopedChatHistory("phase0-peer",home1,{roomSlug:room1.slug}),denied);
  await assert.rejects(scoped.scopedChatPost("phase0-peer",home1,{roomSlug:room1.slug,content:"Must not be written",clientRequestId:randomUUID()}),denied);
  assert.equal((await f.contexts.get("peer")!.request.get(f.base+chatLiveHref(room1.slug,home1))).status(),404);
  await peer.goto(`${f.base}/commons?room=${direct.slug}`); await peer.getByText(dm,{exact:true}).waitFor();
  for (const row of originalMessages) assert.deepEqual((await f.pool.query("select to_jsonb(m) record from chat_message m where id=$1",[row.id])).rows[0].record,row.record);
  for (const row of originalRooms) assert.deepEqual((await f.pool.query("select to_jsonb(r) record from chat_room r where id=$1",[row.id])).rows[0].record,row.record);
  assert.deepEqual((await f.pool.query("select room_id,user_id,joined_at from chat_room_member order by room_id,user_id")).rows,originalMembers);
  assert.equal(Number((await f.pool.query("select count(*) n from campaign_session where campaign_id=$1", [second])).rows[0].n), 0);
  for (const page of [player,peer,other,god,multi]) await page.close();
  f.complete("community/Campaign split, two Campaigns, same-Campaign DMs, real Server Action forgery, live/reconnect/revocation, no-session chat and exact historical records");
}
