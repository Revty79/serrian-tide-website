# Pass 7 · Living World

[Owner assignment](pass-07.md) · [Status](STATUS.md) · [Numbering](roadmap.md) · [Rulings](../../rules/tabletop-continuation.md)

## Entry and sequence

- [x] Predecessors delivered. Exact release 59408b2a, ledger 196. Keep the signed 5/6 and Maps and Creatures receipts in STATUS. Use private, disposable PostgreSQL 18, file trees and browser clients. No shared migrations or service control, no deployment, no live combat or Pass 8.
- [x] Read the supplied assignment (SHA-256 64fdcd63b733013ccd7b22148b169c1e26afb1803aa2fbedf18e81f66dded2e6), master plan including ``19 and 24–26, current roadmap, decisions, ten-page theme guide and predecessor reports. Map publication, movement and recovery are available. The existing code only crosses at a published link. It does not yet enforce a runtime door, alternate audience or request at that link.
- [x] Trace the write and read boundaries below. Keep the 7A, 7B, 7C and 7D implementation commits separate. Test each locally and qualify the integrated final source once. After interruption compare this register, STATUS, actual Git state and the last receipts before resuming.

## 7A · Environmental interactions

- [ ] Extend the Session command envelope, live guards, request fingerprint, authoritative Campaign, Session and Scene locks, access checks and invalidations. Store Scene interaction state separately from player movement under the existing versioned Scene subject in tabletop_map_state. Include mapless Scenes explicitly. Never send stored state to a Player. Review every query assuming a Room, publication replacement, revocation, closeout, replay and preview. No historical SQL edits.
- [ ] Use published Atlas revisions, terrain and movement. Measure from current Character to footprint or use point, including diagonal corners and supported same-cell actions. Apply doors to runtime visibility and movement. Enforce keys, locks, audiences, automatic and explicit entrances at the existing crossing boundary, including return and level links.
- [ ] Add reusable sign, letter, book, switch, lever, furniture, searchable location, chest, cache and ground actions. Inspect, read, use, toggle, discover and reveal selectively. Prevent hidden data in source, transport, assets, labels, search, caching and notifications.
- [ ] Use existing owner inventory, access, custody, containment, equipment and physical constraints for individual and quantity deposits, drops, transfers and pickup. Verify ownership, partial amounts, unique copies, competing writes and stale requests.
- [ ] Provide nearby indicators, direct click, touch and keyboard, active control switch, individual overrides, approvals, denials, manual rulings and existing percentile checks. Revalidate location, target, revision and audience on resolution. Do not infer missing rules.
- Next work starts in tabletop-map/{records,publication,terrain,binding,read}, tabletop-session/{authority,commands,service}, items and tabletop-interaction. Verify pure geometry and projections, actual database, browser and retry paths. No Pass 7 implementation or test claim at entry.

## 7B · NPCs and improvisation

- [ ] Place existing authorized Campaign NPCs, prepared and World occurrences. Recheck Campaign Creature selection on new use. Use the original definition and continuity services. Never edit source Worlds or fabricate a mechanical profile to name a stranger.
- [ ] Quick Add at the focused map or mapless table, optional name, look and role. Edit, move, introduce, hide, remove and retain identity on explicit save to Preparation. Keep notes private, preserve links to real records, equipment, appearance, relationships and inventory.
- [ ] Reuse tabletop-session conversation audience snapshots, chat policy, Chronicle, handouts and checks for spoken or written scenes, prepared text and choices, rumors and G.O.D. takeover. Test nonparticipants, discovery, reconnect, promotion, reuse, withdrawal and no combat activation.
- Depends on 7A projection, requests and custody. Review campaigns/definition-constructor-service, worlds/world-gameplay-service, Session materials and appearance service at implementation. Next step after 7A is progressive creation and conversation. Untested at entry.

## 7C · Merchants and commerce

- [ ] Use existing shop definitions, offerings, independent and town placements, visits, Player and G.O.D. commerce views, balance and transaction services. Configure an improvised merchant in play, attach an NPC, adjust or suspend stock and prices with audit, continue explicitly. No permanent World changes or automatic restock.
- [ ] Bind access to authorized participants and current proximity or explicit mapless permission. Enforce again during browse, sale, purchase, review, change of terms and completion. Preserve quantity, item, price, currency, capacity, last-stock contention and duplicate controls through every entry point.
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
