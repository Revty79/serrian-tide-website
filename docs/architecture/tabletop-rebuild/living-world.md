# Pass 7 · Living World

[Owner assignment](pass-07.md) · [Status](STATUS.md) · [Numbering](roadmap.md) · [Rulings](../../rules/tabletop-continuation.md)

## Entry and sequence

- [x] Predecessors delivered. Exact release 59408b2a, ledger 196. Keep the signed 5/6 and Maps and Creatures receipts in STATUS. Use private, disposable PostgreSQL 18, file trees and browser clients. No shared migrations or service control, no deployment, no live combat or Pass 8.
- [x] Read the supplied assignment (SHA-256 64fdcd63b733013ccd7b22148b169c1e26afb1803aa2fbedf18e81f66dded2e6), master plan including §§19 and 24–26, current roadmap, decisions, ten-page theme guide and predecessor reports. Map publication, movement and recovery are available. The existing code only crosses at a published link. It does not yet enforce a runtime door, alternate audience or request at that link.
- [x] Trace the write and read boundaries below. Keep the 7A, 7B, 7C and 7D implementation commits separate. Test each locally and qualify the integrated final source once. After interruption compare this register, STATUS, actual Git state and the last receipts before resuming.

## 7A · Environmental interactions

- [x] Extend the Session command envelope, live guards, request fingerprint, authoritative Campaign, Session and Scene locks, access checks and invalidations. Store Scene interaction state separately from player movement under the existing versioned Scene subject in tabletop_map_state. Include mapless Scenes explicitly. Never send stored state to a Player. Review every query assuming a Room, publication replacement, revocation, closeout, replay and preview. No historical SQL edits.
- [x] Use published Atlas revisions, terrain and movement. Measure from current Character to footprint or use point, including diagonal corners and supported same-cell actions. Apply doors to runtime visibility and movement. Enforce keys, locks, audiences, automatic and explicit entrances at the existing crossing boundary, including return and level links.
- [x] Add reusable sign, letter, book, switch, lever, furniture, searchable location, chest, cache and ground actions. Inspect, read, use, toggle, discover and reveal selectively. Prevent hidden data in source, transport, assets, labels, search, caching and notifications.
- [x] Use existing owner inventory, access, custody, containment, equipment and physical constraints for individual and quantity deposits, drops, transfers and pickup. Verify ownership, partial amounts, unique copies, competing writes and stale requests.
- [x] Provide nearby indicators, direct click, touch and keyboard, active control switch, individual overrides, approvals, denials, manual rulings and existing percentile checks. Revalidate location, target, revision and audience on resolution. Do not infer missing rules.
- First implementation in tabletop-map, tabletop-session, items and tabletop-interaction. See test scope below. Repeat in integrated qualification.

## 7B · NPCs and improvisation

- [x] Place existing authorized Campaign NPCs, prepared and World occurrences. Recheck Campaign Creature selection on new use. Use the original definition and continuity services. Never edit source Worlds or fabricate a mechanical profile to name a stranger.
- [x] Quick Add at the focused map or mapless table, optional name, look and role. Edit, move, introduce, hide, remove and retain identity on explicit save to Preparation. Keep notes private, preserve links to real records, equipment, appearance, relationships and inventory.
- [x] Reuse tabletop-session conversation audience snapshots, chat policy, Chronicle, handouts and checks for spoken or written scenes, prepared text and choices, rumors and G.O.D. takeover. Test nonparticipants, discovery, reconnect, promotion, reuse, withdrawal and no combat activation.
- Initial local implementation and results below. Retain all integrated checks.

## 7C · Merchants and commerce

- [x] Use existing shop definitions, offerings, independent and town placements, visits, Player and G.O.D. commerce views, balance and transaction services. Configure an improvised merchant in play, attach an NPC, adjust or suspend stock and prices with audit, continue explicitly. No permanent World changes or automatic restock.
- [x] Bind access to authorized participants and current proximity or explicit mapless permission. Enforce again during browse, sale, purchase, review, change of terms and completion. Preserve quantity, item, price, currency, capacity, last-stock contention and duplicate controls through every entry point.
- [ ] Test negotiations, denial, gifts, adjustments, individual visits, closing, tab races, stale stock, pause, disconnect, lost response and restart. Preserve source and receipt identity. No new currency or resale rules.
- Depends on 7A and 7B. Next inspect tabletop-operations/shop-visit-service and shop-commerce-service at write time and extend the existing active workspaces. Untested at entry.

## 7D · Integrated exploration and release

- [ ] Preserve focused G.O.D. oversight, follow, player preview, pause, split locations, shared transitions, movable panels, dock preferences and meaningful private Chronicle outcomes. Preserve award correction, retirement and simulator controls.
- [ ] Browser journey with independently authenticated G.O.D. and four Players. Steps 1–5 start a mapped Session and enter town, send two into a tavern, one to a smith and one to an alley. Include a third interior and restricted link, search, hidden discovery, real NPCs, stock and loot.
- [ ] Steps 6–11 improvise a stranger, talk, take over, buy, discover a hidden entrance by ruling or authorized check, verify another Player receives no disclosure.
- [ ] Steps 12–18 switch control, submit, approve, race for last stock, disconnect, recover, save NPC to Prep.
- [ ] Steps 19–22 restart isolated application, compare positions, inventory, stock, discovery, access and history, close Session and inspect Chronicle and receipts.
- [ ] Also run unprepared play, ignored route, explicit mapless talk and trade, 2, 5 and 12 participants, revocation, G.O.D. intervention pending purchase, movement invalidation, inventory contention, private artwork and objects. Review captures, small viewports, both published themes and scoped preview.
- [ ] Local lint, types, unit, database, optimized browser, Atlas and retirement regressions, backup and recovery. If schema changes, verify populated 196 upgrade, interruption, rollback and repeat through guided updater with original authentication, inventory, artwork and Campaigns.
- [ ] Publish synchronized final main, check exact validation, recovery, both Ubuntu jobs, publisher, independent OCI, updater selection and installed signed upgrade. Record commits, real timings, failed and incomplete checks, gallery and walkthrough, remaining decisions and readiness. Stop before 8.
- Depends on all three systems. Extend scripts/atlas-convergence-disposable.test.ts and the real journey scripts. Keep evidence in ignored artifacts/phase0-convergence/tabletop-p7. Untested at entry.

### 7A development checkpoint · first focused tests

Scene objects, access lists, active requests and the Session control setting use distinct versioned Scene subjects on 0194, including an explicit mapless path. The earlier room validation now filters only position subjects. Commands lock the Campaign and recheck Scene, Character owner, revision, source rights, position and play state. Use the published crossing boundary for both manual and automatic travel. Authorization applies before sending markers. On the map, only nearby visible targets can return text and permitted contents. Control requests use the existing private called checks, without automatic difficulty or award decisions.

The new tabletop-interaction modules share the Session request receipt. Container deposits reference actual inventory custody. Picking up another Character's allocation releases just that quantity and changes ownership in the same transaction, retaining the exact copy ID where permitted. Block remote recovery of a mapped deposit through ordinary inventory while the Scene runs. The picker is restricted to loose, inactive stacks and transferable copies. Empty and detach specialized equipment first. Nested physical containers remain under their existing inventory controls.

First interaction, command, control and journey compiler runs passed. Nine focused reach, access, travel and command tests passed in access-t.log. DOOR uses real independently authenticated browsers, isolated private files and PG18. Its first execution is in progress. Additional policy changes made after the runtime copy require a fresh run. No schema file or service change. Next verify the actual browser journey, failed and stale writes, locked links, explicit approvals and pickup contention before 7B.

### 7A · browser and policy follow-up

- The first DOOR observer incorrectly treated the submit button changing to Saving as a completed approval. The corrected wait observes the actual empty approval queue. Retain door-a.log. The fresh door-b run passed all 9 groups on an owned DEV build, ledger 196, zero page errors. Review captures 04-read and 06-pending. The Next server logged a destination stream closure on teardown. Record browser transport separately from page failures.
- Added G.O.D. review for uncustomized Atlas crossings and ground drops, private check requests, stale approval guards and an inventory recovery test. The expanded door-c run verified movement invalidation, private denial, locked direct crossing refusal, actual inventory key, automatic building entry and preserved peer location. It failed later while locating Complete Scene through a URL which restored the Map workspace. Use the actual Scenes control and retain the failed run. The catalog now uses the same Campaign and catalog visibility checks as Prepare.
- Pending 7D qualifying coverage includes optimized and large participant journeys, account revocation, NPC and merchant authorization, private media, restart, theme and small-screen checks. Use new screenshots after the later systems are integrated. Gate all downstream claims on actual results.

### 7A · working checkpoint

The corrected browser used the visible Scenes button. door-d passed all eleven groups with exit zero on an isolated 196-entry PG18 and development Next build. Active Scene recovery was refused through ordinary inventory. After closing the Scene through the website, the Campaign G.O.D. could recover that same deposit normally. See DOOR/results.json, retained screenshots and attempt folders. Focused typechecking, changed-file lint and diff checks passed. Access and geometry tests passed 9/9. No new migration. Keep exact-copy, content and check coverage, stale publications and additional end-to-end cases in integrated verification. No independent owner, physical-device, release or shared deployment claim. Next implement 7B in the existing NPC and communication services.

### 7B · NPC occurrence checkpoint

- 7A implementation commit 8f1acff795f1b66a78989c1584be506422c640eb. The new people.ts reuses ordinary, current World directory contacts from the selected Atlas publication, Campaign Characters and saved private Preparation notes. A placed NPC has its own Scene identity and optional authorized source, starter portrait, role, location, text, private relationships, handout reference and dialogue. No source edit, AI or combat action. New Creature use checks Campaign selection. An explicit Save NPC to Prep creates a native simple NPC with incomplete Race, no attributes and no starting credit grant. Existing NPCs retain their own identities. Reuse the normal simple and detailed editors for further mechanical authoring. Session-specific handout rights never carry to the next Session.
- Private conversations use the existing Chat actor, rate policy, Session messages, frozen Character and account audience and Chronicle. Taking over disables prepared choices for that conversation. An approved related handout is named only for actual readers. There is no implied share.
- PEOPLE first missed a labelled select, then exposed a genuine refusal when a single prepared response tried to send a second line immediately. One input now reserves two lines in the actual rate quota and uses the ordinary interval between inputs. Retain people-a/b. people-c verified eight groups, including five private lines, source linkage, G.O.D. takeover, save once, missing origin and stats, reuse in a mapless Scene and no page errors. The next run uses an explicit line count in checkMessageRate, with direct NPC give and receive tests. Focused compilation passed including the added tests.
- Next inspect the real item exchange and retest through 7D. Final cross-phase qualification, merchant behavior, pause/rejoin and real mapless play are still pending.

### 7B · working checkpoint

people-d passed ten isolated development browser and database groups with exit zero. A saved NPC offered two actual items, a Player claimed and returned one, and the G.O.D. received both remaining lots as that NPC. The three original items remained accounted for, with no extra Character inventory or custody residue. Removing the map occurrence withdrew the sprite and talk affordance without deleting the saved NPC. Starter appearance and text dialogue were reviewed in the browser. Advanced editor, private handouts and integrated mapless use retain their own acceptance checks. No schema or shared service change. Next bind existing visits and signed-in commerce checks for 7C.

### 7C · implementation underway

7B commit e923ee9d9d75ab54f798130192bb932542ca2716. Market work uses the shop and offering constructors, Campaign-specific stock, real visits, shop-commerce-service, PlayerShopVisit and Shops & Loot. An independent shop placement may be private. The Scene occurrence authorizes a specific Player to start a visit without granting a global reveal. Recheck visitor identity, position, source rights and shop availability in the visit reader and common transaction lock. Explicit G.O.D. review must still be required when the Shop normally permits immediate purchases. Existing prepared shops without an occurrence retain ordinary authorization.

Use exact quantities, listing versions, shop balance versions, notes and Chronicle adjustments. No monetary defaults except the existing empty closed shop. Existing checkout, requests, prices, gifts and negotiations remain authoritative. Session shops use the actual Shop record and an explicit keep choice. Archive temporary shops on completion with a lifecycle record, retaining receipts and checking for other uses. New work in market.ts, trade-access.ts, commands, controls, projection, Chronicle and shop visit and commerce services. No historical schema edit. Thirty-four commerce, placement and interaction tests pass in visits-unit. First browser and compiler checks underway. Next inspect actual G.O.D. and Player journeys, contention, review and correction cases.

### 7C · merchant checkpoint

- market-a collapsed an already open section. market-b proved the unowned, unofficial fixture item was absent from the authorized catalog. Set the owner only in the disposable fixture. market-c exposed a real SELECT FOR UPDATE on the read-only player snapshot. Read currency without a lock in this view and preserve the lock in every money operation. Keep all three attempts.
- market-d passed eight groups, zero browser errors, isolated ledger 196. Active Quick Add, item catalog, private placement, immediate purchase, stock and both balances, replay while awaiting approval, refusal of stale terms and cancellation on suspension. See 04-market and 05-checkout. Restored archived shops no longer inherit temporary placement restrictions from completed Sessions. The harness can now seed four independent Players without an existing Session.
- The full disposable commerce integration test passed with exit zero including sale and purchase policy, approvals, privacy, precision, concurrency and state protection. Changed-file lint and focused compilation passed. No additional schema. Next integrate town movement, competing purchases, disconnect, mapless play, recovery, closeout and the signed release in 7D.
