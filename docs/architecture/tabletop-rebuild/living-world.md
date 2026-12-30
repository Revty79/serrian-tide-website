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
- [x] Test negotiations, denial, gifts, adjustments, individual visits, closing, tab races, stale stock, pause, disconnect, lost response and restart. Preserve source and receipt identity. No new currency or resale rules.
- Depends on 7A and 7B. Next inspect tabletop-operations/shop-visit-service and shop-commerce-service at write time and extend the existing active workspaces. Untested at entry.

## 7D · Integrated exploration and release

- [x] Preserve focused G.O.D. oversight, follow, player preview, pause, split locations, shared transitions, movable panels, dock preferences and meaningful private Chronicle outcomes. Preserve award correction, retirement and simulator controls.
- [x] Browser journey with independently authenticated G.O.D. and four Players. Steps 1–5 start a mapped Session and enter town, send two into a tavern, one to a smith and one to an alley. Include a third interior and restricted link, search, hidden discovery, real NPCs, stock and loot.
- [x] Steps 6–11 improvise a stranger, talk, take over, buy, discover a hidden entrance by ruling or authorized check, verify another Player receives no disclosure.
- [x] Steps 12–18 switch control, submit, approve, race for last stock, disconnect, recover, save NPC to Prep.
- [x] Steps 19–22 restart isolated application, compare positions, inventory, stock, discovery, access and history, close Session and inspect Chronicle and receipts.
- [x] Also run unprepared play, ignored route, explicit mapless talk and trade, 2, 5 and 12 participants, revocation, G.O.D. intervention pending purchase, movement invalidation, inventory contention, private artwork and objects. Review captures, small viewports, both published themes and scoped preview.
- [x] Local lint, types, unit, database, optimized browser, Atlas and retirement regressions.
- [x] Exact hosted backup and recovery. If schema changes, verify populated 196 upgrade, interruption, rollback and repeat through guided updater with original authentication, inventory, artwork and Campaigns.
- [x] Publish synchronized final main, check exact validation, recovery, both Ubuntu jobs, publisher, independent OCI, updater selection and installed signed upgrade. Record commits, real timings, failed and incomplete checks, gallery and walkthrough, remaining decisions and readiness. Stop before 8.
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

### 7D · integrated checks underway

Merchant checkpoint 21f395ec5c58a6f24f6dd76e94b40179c13e836c. The disposable town journey uses Quick Start with no existing Session and four separate Player logins. The same World services approve the Lantern Room tavern, smithy, restricted Vault and Harbor walk. Movement uses authenticated reads and Session commands. Gameplay prompts, purchases, closeout and Chronicle use browser controls. The harness may replace only its own child server.

The first draft compiler flagged an unfinished restart assertion. The initial runtime could not serve login. Only 292 of 4,477 input paths were still present in its temporary tree after the copy. The repository inputs were intact. Preserve town-a and town-ts. Write captured bytes with fresh timestamps and compare all 4,477 against the source digest before runtime work. The focused compiler and lint passed on the expanded journey. All 3,374 feature tests in 450 files passed with exit zero. Full validation and integrated results pending.

### 7D · development results

- town-b exercised all 22 steps plus mapless interaction, role loss and private refusal. First restart took 31,571 ms. The run **failed** overall. A component connection reset during replacement and the browser recorded a network error. The retained interrupted-results and transport files distinguish this from state loss. No browser errors are excluded. Record time, stack and route for any future page error. Test a controlled restart after the clients finish rendering the saved NPC, keeping the live streams open.
- town-c starts exactly the intended human roster and clears preselected fixture NPCs. Both website themes and a contained custom appearance passed with a real Strongbox panel, including the 390 CSS pixel check. Real competing buyers received one copy. Server replacement and the state comparison passed with zero browser errors through step 20 in 34,290 ms. The added test then tried to walk during an active visit and the existing movement guard correctly refused it. Keep this failed run. Explicitly choose Leave Shop before testing out-of-range trade. The approved discovery now waits for the actual marker before taking the screenshot.
- The original mobile panel occupied much of the map. Group the short actions, keep the header within the panel and leave the zoom tools accessible. Add an exact charged-item double claim and a private percentile request before the G.O.D. ruling. The full 3,235-root type check passed on the first implementation and focused checks passed after those additions. Lint passed with the existing unused LoreFamily warning in scripts/worlds-stories-checks.ts. The optimized journey and regression matrix remain in progress.

### Trying it at your own table

1. Choose a Campaign you own in Convergence. In **Prepare → Maps**, select **Add World map**. Review the starting position, scale, walkable ground, player title, linked places, artwork and connected maps. Approve the linked interiors too. Changes to your source World stay separate.
2. Use **Quick Start**, check the Characters you want to bring along, then choose the town and start a mapped Session. You can also start mapless. Open **Map** to follow a Character or view the map as that Character. Give Players the normal Play page. Never share your G.O.D. session.
3. On the map, focus a Player and use the map's **Quick Add**. Place a sign, a searchable spot, a chest and an NPC. Choose who can see each one. For a secret route choose the actual published entrance, make it discoverable, and associate the search location. The Player can walk to it with the arrow keys or click to move, then use **E** or select the marker. Try an individual override and switch the Session to G.O.D. approval. For a check choose an existing skill path or attribute. A result still needs a ruling.
4. Introduce an NPC with an optional name, role, opening line and choice. Reply privately or talk aloud. Save an improvised NPC to Prep only if you want to keep it. The normal Campaign editor is where you finish an incomplete NPC. In Narrative or Table use **NPCs and interactions** and **Talk or trade**. Mapless people need an explicit introduction.
5. Choose **Make a merchant**, attach an eligible shop or create a closed temporary shop, add authorized Campaign merchandise, confirm quantities and prices, then open it. **Trade** opens a visit. Use the normal Shop tools to buy, sell or review terms. Finish a visit with **Leave Shop** before moving again. Keep a temporary shop explicitly to reuse it. Closing the Session archives unused temporary definitions while preserving the transactions.
6. On a second account check that secret information and private replies stay private. Rejoin after a pending action. Finish visits and checks, complete the Scenes and finalize the Session. Search **Prepare → Chronicle** for the name of the item or a word from the conversation. Use the ordinary award review if a correction is needed. Exploration confers no automatic XP.

### 7D · optimized focused checkpoint

- The first optimized run reached the stable restart in 6,791 ms, then observed the text Leave Shop disappearing during submission. It read the prior membership while the button still said Working. Preserve proof-townopt. Observe the actual shop heading being removed. No change to the service or its movement guard.
- checked-townopt passed all 17 groups including 22 journey steps, explicitly empty NPC roster, a second two-participant mapless Session, revocation with an active merchant, third interior and ignored route, and movement denied until leaving the visit. Restart plus rejoin and verification took 6,966 ms. The test job ended normally. Reconnect here includes a Player navigating away during a pending request and re-entering through the website. The separate server test replaces only the owned child at a stable point with all five connections open. Preserve the earlier interrupted-render failure as a limitation.
- The unchanged optimized site passed checked-door (13 groups including private WIS check, two competing submissions for a single charged item with unchanged charges and ID), checked-market (8 groups) and checked-people (10 groups). In MARKET two equal pending submissions return one request, and closing the shop cancels it without losing the prior receipt. In PEOPLE the same saved NPC appears in a second Scene, exchanges real items and is retained after removal from the map. Earlier commerce and stack contention results remain valid. No new automatic awards, combat actions, invented economics or autonomous NPC behavior.
- Final input digest for this set is 645f4c43159c18dffeceffea5089bb51bab5f6c2dbf929766f068b3ac367f0f0, including scripts after the observer correction. Production reuse compares every application, migration, operator, asset and build input. The historical harness field newMigrations is relative to the original 192 baseline. Pass 7 adds **zero** on top of 196. Test reports are private under artifacts/phase0-convergence/tabletop-p7. A client navigation or restart can abort streams. Keep the transport logs separately from uncaught page errors.

### 7D · multiplayer measurements

| Signed-in accounts | Owner acknowledgment p95 | Peer display p95 | Offline replay p95 | Foreground frame gap p95 | Aborted POSTs |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 102 ms | 835 ms | 815 ms | 18 ms | 3 |
| 5 | 106 ms | 835 ms | 854 ms | 18 ms | 20 |
| 12 | 122 ms | 1,373 ms | 1,377 ms | 19 ms | 56 |

Each row includes one owner, separate Chromium accounts for each Player, four broadcasts, one offline message and 60 foreground frame samples. Q/scale.json and Q/cleanup.json have the full counters. Peers rejoined without duplicate signal lines, with 2, 5 and 12 expected streams, no blocked queries and zero remaining streams after closure. Preserve the aborted POST counts and stream diagnostics. These figures cover a short loopback conversation sample. Twelve concurrent map renderers, WAN latency, hardware limits and physical touch remain unmeasured. The town run used four independent Players on maps, plus one G.O.D.

N passed ten groups including a lost response, replay, restart, private views, correction, stale pause stamps, offline draft preservation, withdrawal and stock contention. O passed sixteen groups including movement, reciprocal transitions, current and historical publications, continuity, theme, restart of play in a new Session and private terrain. The exact final 3,235-root typecheck passed with exit zero.

### Integrated local result and release handoff

The earlier workflow F passed all 36 groups, including sale terms and reverse accounting, prior combat history preservation, retirement, awards, themes, invitations, handouts, private chat, resumption and Chronicle. The eight optimized jobs cover 113 groups including repeated fixture checks. Every job exited zero with zero recorded browser page errors. The private gallery at artifacts/phase0-convergence/tabletop-p7/index.html contains 123 screenshots. Reviewed the desktop and 390 px Strongbox panel, account split, private reply, alley, stock and purchase history. Simple test interiors and synthetic items demonstrate technical use. Owner artistic and physical device acceptance remain separate.

The local implementation uses tabletop_map_state introduced by 0194. Existing installations must still reach the 196-entry ledger with 0195_campaign_creatures. No historical migration or updater changes. The next step is exact GitHub main validation, environment recovery, both Ubuntu jobs, signed publisher, installed guided acceptance and independent selection. Record the immutable commit, workflows, image and decision in the owner delivery and private tabletop-p7/release.md after publication. These checks cannot certify themselves in the source they test. Preserve the last qualified release until all gates pass. No deployment or new pass is authorized.

Known limits include simple test scenery, small local timing samples, stable server replacement versus an interrupted render, eligible loose inventory only, deliberate G.O.D. decisions for manual checks, and no hardware or public network exercise. Keep the separate Campaign World onboarding simplification on the usability backlog. Live combat remains retired.

### Pass 7 · production compiler correction

0bca5f677524139595c3b90c2ac312f43a6450b9 passed normal 52641896798 and recovery 52641896681. Do not publish or deploy that checkpoint. Ubuntu 52641896704 and its dependent publisher 52641896763 refused. Preserve all attempts.

1. Attempt 1 refused an out-of-viewport Full Screen control after map navigation. Local owned replay of the native hierarchy, kits, published genres and navigation passed. No change to the Atlas controls or test.
2. Attempt 2 retried only the failed job. The source image name includes the current run attempt. Use a complete Ubuntu workflow retry to provide that same-attempt artifact.
3. Attempt 3 refused a disabled Geographic feature control after a floor-plan reload. The independent exact-source local replay passed. Both browser failures remain unexplained.
4. Attempts 4 and 5 reached the fixed V8 heap limit during the production TypeScript check after successful Next compilation and type generation. No screenshot or other image was added by the implementation commits. Local production diagnostics reported 3,426,317 K of TypeScript memory use. The first diagnostic without fresh production type generation refused inconsistent generated dev route declarations. Repeat the framework typegen normally in a clean runtime. Keep both receipts.

The build now uses the installed TypeScript compiler API in two serial children. Both parse the complete tsconfig.website.json, preserve all 1,881 production roots on the local Windows fixture and see every generated, imported and ambient source. Both require strict no-emit, full syntax, config, option and global diagnostics. They split only the per-source semantic traversal between Worlds/map rendering and the rest. Abort on any diagnostic, abnormal exit, missing report, changed content or compiler inputs, missing source, duplicate or incomplete coverage before stamping. No skip flags, resource limit changes or loose declaration stubs. The existing all-root normal CI checks remain separate.

Local exact-application test under 3,328 MiB covered 843 + 2,727 = 3,570 files, with 2,774,664 and 3,228,244 KiB peak RSS. Twelve deployment tests passed, including native tsc comparison on valid data, cross-file type failure, generated validator failure and imported non-root dependency failure. Changed-file lint passed. Repeat the optimized town test and all hosted checks for the corrected commit. The next assignment is queued behind successful qualification and reporting.

### 7D · corrected build replay

The fresh optimized build verified all 3,570 files, with observed worker peak RSS 2,692,984 and 3,233,092 KiB. The first browser replay verified independent positions on the server, then a screenshot helper waited for Rowan's previous sprite after the smithy client had already entered the building with a letter marker. Retain buildfix-town. Wait for the correct title, coordinates and rendered canvas on all four clients before checking their captures. Focused types and lint passed. On the same optimized application, buildfix-town-b passed all 17 groups, including 22 steps, stable restart and comparison in 11,390 ms, closeout, mapless play and active revocation. The complete harness digest including the updated observer is 3a3708aade6db4b17d09e20099a412650083bd56f419d828d831d4fbdb0cd959. No application, Atlas, resource, updater or schema change. Repeat the full hosted gates for this build correction.

## Qualified release · December 29, 2026

Pass 7A–7D qualified on main at **694f31a75492fe9c042d954e3ae5304915d30d3c**. [Validation](https://github.com/Revty79/serrian-tide-website/actions/runs/52670185574), [recovery](https://github.com/Revty79/serrian-tide-website/actions/runs/52670185688), [Ubuntu, artwork and sprites](https://github.com/Revty79/serrian-tide-website/actions/runs/52670185834), [publisher](https://github.com/Revty79/serrian-tide-website/actions/runs/52670185556) and [installed command](https://github.com/Revty79/serrian-tide-website/actions/runs/52684699517) all passed on the first attempt for the corrected source. Independent registry and updater evidence in local `artifacts/atlas-v2/unified/qualified-release-694f31a7.json` verified the signature, digest and official source and selected this exact SHA first.

Immutable image `ghcr.io/revty79/serrian-tide-website@sha256:f164cfd702616185a8472852baa3979860fc057c492e35b7b6b260d8fe68c826`.

The real installed command in the owned runner verified the old signed 173 writer, upgrade to 196, separate approvals, paired restoration, refusal of active clients, failed startup, forward recovery, preserved account session, World, Campaign and Creature identities, exact artwork and unchanged repeat. The cold candidate operation measured 81.39 seconds on that runner. This cannot predict the owner's hardware, database or private storage timings. The comparison build stayed within its one CPU, 3,328 MiB heap and 4 GiB container limit with no OOM kills, although peak container usage reached the limit. Keep checking resource margin. DEV was still at 195 on the latest read-only check. Production state is unverified. No deployment was performed.

This completes the technical entry gate for the owner's separately authorized Pass 8 and 9 queue. Owner playtesting and independent artistic and physical-device review remain open. The separate overall Campaign World setup simplification remains pending. No live combat is present in the qualified Pass 7 release.
