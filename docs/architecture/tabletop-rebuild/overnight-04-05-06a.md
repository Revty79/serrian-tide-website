# Cody | Serrian Tide Tabletop overnight assignment

Repository Revty79/serrian-tide-website • Pass 4, then isolated Pass 5, then conditional Pass 6A only

## Queue and authorization

Finish the existing Pass 3 job first. Do not interrupt, reset or duplicate any running verification. Record the final source, hosted checks, signed image digest, updater selection, installed-command rehearsal and remaining exceptions. The latest observed application commit is 522c2b4ab7519cba8741285689867b2bba41f5bc. The preceding 2d22bdba schema fixture alone is not a release candidate. Recheck actual main and intervening changes. A push alone is insufficient evidence.

Delivery of this brief authorizes this sequence once Pass 3's required checks and report succeed. This is a one-time exception to the previous stop before Pass 4 and between 4 and 5. It does not declare owner acceptance or waive independent review. While a job is pending, prepare independent read-only audits and test plans. If qualification fails, diagnose and resolve in-scope failures before building on them. Do not bypass checks or assume a missing result passed.

Work autonomously in the order below. Do not skip ahead to fill time. Take each stage through its acceptance checks. No new owner prompt is required between successful internal checkpoints. Treat missing rules as explicit unresolved decisions and continue unaffected work. No production deployment, shared DEV restart, changes to owner data, new paid services, microphone capture on real users or alteration of unrelated work.

## Start here after any context reset

Read the applicable AGENTS.md, Git status, active jobs and docs/architecture/tabletop-rebuild/STATUS.md. Create that file before implementation if absent. Save this assignment as docs/architecture/tabletop-rebuild/overnight-04-05-06a.md and link both files from the audit README. Record the current gate, last verified commit, remaining requirements and one exact next action. Update the checklist at each checkpoint without triggering release loops.

Read preparation.md, workspace.md, verification.md, multiplayer.md, ownership.md, combat.md, rulings.md, atlas.md and roadmap.md in the audit directory. Read the repository master plan, especially §§19–24, and ten-page theme guide. The following revised schedule supersedes the old numerical labels. Keep all confirmed mechanics and all §24 website theme rules. No unrelated UI redesign.

## 25. Delivery and continuity

**Scope precedence.** §20.6 controls sequencing. Preserve all approved functionality, rules, visuals and acceptance journeys. When reading older references, use the subject and this crosswalk. Keep technical notes from earlier commits intact. The original T0–T10 design phases are a separate historical system.

| Earlier pass | Current pass | Work retained |
|---|---|---|
| 1–3 | 1–3 | Audit, interface and preparation |
| 7 | 4 | Multiplayer and recovery |
| 8 | 5 | Simulator and Initiative |
| 4–5 | 6 | Atlas, sprites and movement |
| 6 | 7 | World interactions including NPCs and shops |
| 9–10 | 8 | Tactical play and automation |
| 11 | 9 | Visibility and environment |
| 12 | 10 | Traditional VTT qualification |
| 13–14 | 11 | Blueprints and authored progression |
| 15–16 | 12 | Unattended adventures and publication |

**Shop boundary.** Keep permanent shop definitions, merchants, catalog, base prices and geographic links in Worlds. Prepare chooses which appear. Tabletop operates visits, campaign stock, price changes, sales and receipts. A purchase in one Campaign must leave the source and other Campaigns unchanged. A temporary merchant stays local unless explicitly saved with permission. Preserve existing mapless shop interactions during earlier passes.

**What can be tested.** Pass 3 covers preparation and mapless noncombat workflows. Pass 4 proves multiple real clients. Pass 5 tests combat logic in isolation. Pass 7 supports multiplayer exploration. Passes 8–9 bring combat into real play. Pass 10 qualifies the traditional game. Pass 12 qualifies unattended modes. Owner playtesting may wait. Keep automated and independent technical verification throughout.

**Durable progress.** Maintain docs/architecture/tabletop-rebuild/STATUS.md in the working repository. Link it from the audit README. Keep one row per pass and a short current-work section. Record authorization, active branch, baseline, most recent verified commit, changed paths, completed items, next specific action, failed checks, reproduction commands, pending decisions and release status. Separate local completion, pushed source, hosted qualification, updater rehearsal and owner acceptance. Use a local working note for volatile CI updates if committing them would trigger a fresh release. Never self-certify a later commit from earlier evidence.

Update after meaningful checkpoints and before handoff. On restart or context compaction, read STATUS.md, relevant plan sections and latest verification notes. Compare with Git status, diff and live jobs before resuming. Preserve unrelated work and running jobs. Never restart finished phases solely because the conversation was shortened. Keep credentials, private records and raw logs out of Git.

**Carry forward.** Check actual Pass 3 results first. Retain Q12 physical permissions and confirmation, Q13 selective private sharing, character favorites and expanded synchronized pop-outs as individual tracked items. Verify each against the current implementation. Cover roll authority and audience behavior in 4. Review remaining favorites and pop-outs in 6–7 and prove them by 10. Bring unresolved timing or combat rules to the owner before dependent execution.


## Pass 4 | Multiplayer first

Deliver a working mapless multiplayer session. Reuse the Pass 3 receipts, invitation and preparation services, Session chat and Chronicle. Reconcile the observed 192-to-193 migration, existing status and historical data. Establish the unchanged baseline before modifications. Keep the existing EventSource refresh path if it meets measured requirements.

### A. Establish the repeatable table

1. Reconcile docs/design/tabletop/serrian-tide-tabletop-master-plan-v2.md with the crosswalk below. If it ends at §24, add this sequence as a clearly dated superseding addendum and link it at the top. Preserve intervening edits. Do not require another upload. Add the status file from §25. Point the existing roadmap at §20.6 and label historical numbering. Do not overwrite more recent decisions.
2. Extend the existing disposable Convergence browser and PostgreSQL fixtures. Provide one documented repeatable command for an isolated Campaign with one G.O.D., two independently authenticated Players with assigned Characters, a nonmember, two Scenes, a merchant with one remaining item and a private handout. Use normal UI actions after fixture setup. No shared DEV or owner records. Do not add an impersonation shortcut.
3. Record the pre-change results. Trace the existing server actions, transactions, EventSource invalidations, membership guards, polling and companion window. Preserve viable transports. Introduce additional infrastructure only for a demonstrated gap and explain its deployment and fallback behavior.

### B. Implement shared state

- Keep the existing server records authoritative. Validate actor, assignment, Campaign, Session, Scene and affected record on each read, write and subscription. An event signals a refresh and grants no additional access. Filter event audiences and payloads before sending.
- Synchronize entry, waiting, late join, departure, active Scene, roster, rolls, pending checks, notes shared intentionally, handouts, shop changes, requests, equipment, awards and closeout. Keep direct messages separate from Campaign messages. A G.O.D. switching focus cannot relocate a Character.
- Give each committed action a stable identity appropriate to the existing service. Prevent duplicate effects across retries, tabs and reconnects using server transactions and durable receipts. Handle conflicting writes visibly. An older response must never overwrite newer committed state or silently discard a user's draft.
- Show honest connection states. Separate online presence from membership and readiness. Avoid ghost participants after tab closure. Recover after dropped events, offline changes, sleep, refresh, connection replacement and isolated server restart. Reauthorize and reload a consistent snapshot when an event gap cannot be replayed.
- Recheck access when membership or Character control changes. Stop stale subscriptions, clear unauthorized views and deny subsequent reads and writes, including companion windows and media. Never disclose a hidden check through a count, notification, animation or history update.
- If absent after Pass 3, complete Q12 physical-roll policy and confirmation plus Q13 player sharing with selected viewers. Preserve exact roll identity, original result, audience changes, G.O.D. access and correction history. Do not expand a result grant into sheet or secret-check access. Percentile only.
- Establish an authoritative G.O.D. pause for supported live actions. Document what pauses and what remains available, including communication and inspection. Check pause at commit and prevent replay on resume. Preserve outstanding decisions after disconnect. Do not make a Player G.O.D. or invent a timeout result. Leave combat timing to Pass 5.

### C. Required evidence

| Exercise | Acceptance |
|---|---|
| Two Players and G.O.D. | Join independently, split Scenes, switch G.O.D. focus, transfer a participant deliberately, then reconnect. Each client sees only authorized state. |
| Dice and handouts | Call a group check, interrupt one response, retry it, share a private result with one recipient, revoke access and test secret checks. Verify ledger rows, notifications, payloads and secondary windows. |
| Commerce and rewards | Race two purchases for the final item. Exactly one purchase succeeds. Retry a successful request and verify stock, currency, inventory and awards change once. |
| Network failures | Drop a connection after commit but before acknowledgment, delay an older response, reconnect and restart the isolated server. Pending choices and receipts survive. |
| Pause and role changes | Race a write against pause, reconnect a removed member and attempt stale actions. Show the final authoritative outcome and preserve private drafts safely. |
| Scale | Exercise 2, 5 and 12 concurrent participants and identify role counts. Record measured update delays, reconnect times, errors, resource use and stream cleanup. Distinguish real browsers from simulated clients. |

Retain a fast multi-account smoke test for every later pass. Add movement and doorway transitions in 6, merchant contention in 7, combat reactions in 8 and visibility in 9. Do not claim working movement or integrated combat during Pass 4.


### D. Communication and Chronicle

Preserve three boundaries. Campaign Chat continues between Sessions. Each Session has its own durable conversation with existing Scene restrictions in split play. Private messages remain private. Show the destination and audience before sending. The G.O.D. can review authorized Session history from the Campaign after closeout. Test two Sessions in one Campaign, a different Campaign, concurrent Scenes, a late join and revoked membership. Verify no cross-delivery, missing authorized messages or duplicate entries after reconnect. Keep system events separate from private messages.

Confirm bookmarks, canon annotations, existing positive supplemental XP and handout withdrawal survive reconnect without duplicate effects. Never convert elapsed connection time into XP. Record only established gameplay facts. Preserve historical attribution and limits on older data. Reproduce the reported early stream closures and determine whether they cause a missed event, stale authorization or resource leak.

Voice is a feasibility evaluation for this assignment. Assess browser support, secure origins, signaling, authenticated rooms, network traversal, relay and hosting cost for 2, 5 and 12 participants. Include push-to-talk, mute, open-mic consent, channel access and text fallback. Use synthetic audio only for any isolated feasibility test. Document a recommendation and blockers. Do not ship voice, recording, transcription or paid infrastructure. Never treat a voice connection as a recorded conversation.

### Pass 4 gate

Provide a repeatable command, isolated fixture instructions, actual measured concurrency and browser evidence. Require the core multi-account journeys, recovery, privacy, roll policy and sharing, pause, chat isolation and transaction integrity to pass. Record measured scale limitations honestly. Fix regressions before proceeding. If the gate cannot be met, finish independent Pass 4 work and prepare Pass 5 rule evidence only. Do not start dependent implementation. Create a recoverable Pass 4 source checkpoint.

## Pass 5 | Isolated combat simulator and continuous Initiative

Build and exercise a real server-side simulation with deterministic, synthetic scenarios using the same authoritative rule functions intended for later live play. Keep all legacy routes, real combat mutations and historical callers fenced. No public combat UI. A working command-line or isolated test harness is required. Avoid a second rules implementation that would have to be rewritten for Pass 8.

1. Record rule-by-rule evidence and tests. Use approved decisions, current canonical source records and the audit. Identify which behaviors are resolved, contradictory, missing or awaiting owner judgment. Do not infer rules from mockup numbers. Keep unresolved actions visibly blocked or pending a ruling. Never quietly choose a convenient default.
2. Exercise calculated Initiative with no Initiative roll, continuous descending flow, signed balances, Round boundaries, unfinished work, competing declarations, interruptions, reactions, defenses, reinforcements, fleeing, departure and reentry. Preserve independent control over Round transition. Stop automatic progression for meaningful decisions.
3. Reproduce the suspended-actor issue in combat.md. Distinguish departed actors from present actors with conditions. Run departure, two Round boundaries, save, reload and lawful return through the simulator. Departed actors gain no Initiative for absent rounds. Do not invent paralysis or inactivity debt rules.
4. Use controlled square-board fixtures before Atlas. Keep accurate distance, diagonal geometry, footprint and corner clearance. Apply max(1, ceil(cost)) separately to each positive step after applicable verified modifiers. Demonstrate two 0.75 steps cost 2 and two 1.25 steps cost 4. Never round physical distance to calculate the next step.
5. Use only Serrian Tide percentile d10 pairs for applicable rolls. Preserve existing 01 and 100 conventions, immutable roll evidence and visibility. Exercise source-backed attacks, defenses, damage, armor, Soak, hit locations, injuries, status, equipment, ammunition, Mana and spells. Track exactly which paths were executable. No invented fallback math.
6. Compare the Rowan/Mira sequence and affordability cases in combat.md against authoritative traces. Include tied actions, hidden defenders, interrupted firearms, invalid authored values, revoked control, retry after lost acknowledgment, mid-action reconnect and repeated corrections. Prove a resource or reward is never spent or granted twice.
7. Exercise two independently authenticated actors submitting competing intentions through the isolated service. Preserve pending choices and replay a saved checkpoint deterministically. Keep separate encounters isolated. Do not settle split-party clock synchronization, grapple escape, disputed simultaneous outcomes or other unresolved mechanics by assumption.
8. Retain the historic combat-denial tests. Investigate the unresolved inventory contention assertion from Pass 1 with explicit causes for each rejected operation and a separate lawful success case. Never open retired execution paths to make legacy tests green.

### Pass 5 gate

Provide executable scenarios, a readable example trace, a source-to-test matrix, the exact remaining decisions and a verified checkpoint. Confirm the simulator has no path to live Character, Campaign or inventory changes. Do not claim full combat readiness from scenario tests. If material rules remain unresolved, report partial completion, finish independent tests and limit 6A to read-only analysis. Do not advance past an unverified dependency.

## Pass 6A | Conditional read-only Atlas preview

Only after the previous gates pass. Establish the first usable Campaign-to-Atlas bridge in an isolated, permission-tested scope. Read all three blockers in atlas.md and verify the actual code. Reuse the existing AtlasReadModel, readAtlasModel, map reader and renderer. Worlds remains the sole map editor.

- Use a synthetic Campaign with an already authorized map reference. Bind a precise approved revision and artwork versions. Verify exact Campaign, Session, role, Character, audience and asset entitlements for every read. Campaign participation must never grant World editor access.
- Show one G.O.D. preview and the same map through a different Player’s permitted view. Verify native and imported artwork, rectangular proportions, layers and scale where supported. Review direct asset, thumbnail, chunk and historical-window requests. Never send protected geometry, actor information, private notes or unapproved artwork to players.
- Test a newer source revision, inaccessible historical data, access loss, missing art, reload and a mapless Session. No silent switch to latest. Fail closed with a useful mapless path. Compare the source before and after. Report remaining calibration and publication gaps.
- If no approved grant or safe pinned projection exists, stop the preview at the safe boundary. Deliver evidence, contract tests and exact decisions needed. Never create cross-owner rights or weaken access to demonstrate a map.

Stop after 6A. Full mapped Quick Start, equipped sprites, movement, free roaming and Pass 7 NPCs, shops, doors and interaction remain together for the next assignment. Do not activate combat, add live automation or implement the Store.

## Verification and overnight handoff

Use focused tests as you work. Retain separate commits and evidence for each stage. Follow repository-required phase and release checks. Run applicable type, lint, unit, PostgreSQL, migration and rollback, development and optimized browser checks, retirement denials and clean build verification. Preserve existing results and report interrupted attempts separately. Test on isolated checkouts, databases and ports. Never interfere with the owner's running site.

Commit and push verified work according to the existing workflow. Avoid overlapping publisher jobs. Verify hosted results and signed release, updater selection and installed-command rehearsal against the exact published commit. Never force-push or deploy to Production. If a stage blocks, preserve the last verified checkpoint and keep unfinished work separate.

Report each stage as verified, partial, blocked or not started. Include exact commits, migrations, test counts, actual screenshots, role and concurrency matrix, release evidence, unresolved defects, scope exclusions and the exact next action. Include a short owner walkthrough for a private G.O.D. and two Players, without introducing a production impersonation feature. Finish with only the specific questions that require owner decisions, each with a concrete gameplay example. Do not claim owner acceptance.
