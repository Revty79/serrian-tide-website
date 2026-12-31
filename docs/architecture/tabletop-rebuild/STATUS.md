# Tabletop rebuild · current status

[Overnight assignment](overnight-04-05-06a.md) · [§20.6 and §25](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md#206-current-implementation-passes) · [Historical audit](README.md)

## Current work

The [revised Phase 11 brief](revised-phase-11.md) replaces the old pass sequence. Follow the [current register](revised-phase-11-register.md). Keep the [launch priorities](launch-direction.md), established [owner rulings](../../rules/owner-rulings-2026-12-31.md) and [post-launch limits](post-launch-roadmap.md). Stop after 11D. Earlier next actions below are historical.

## Earlier checkpoints

- [Phase 11A · Private adventures](phase-11-register.md) adds a private Adventures panel in Prepare, optional imports and independent Campaign copies. See [first adventure](phase-11-playtest.md). Requires migration 0196 for Adventures. Hosted qualification, installation and owner acceptance are separate.

[Run a playtest](pass-10-playtest.md) · [Functional reference](pass-10-reference.md) · [Mechanical matrix](pass-10-mechanics.md) · [Database catalog](pass-10-database.md) · [Rendering](pass-10-rendering.md) · [Screens](pass-10-gallery.md) · [Verification](pass-10-qualification.md)

- **Pass 10 and both 10A supplements implemented** [Live register](pass-10-register.md) · [Complete assignment](pass-10.md) · [Required sprite correction](pass-10a-sprites.md) · [PixiJS integration](pass-10a-pixi.md). The [local verification matrix](pass-10-qualification.md) and [live register](pass-10-register.md) distinguish 180 passing browser groups over three builds from the exact-source signed release and installed updater gates. Retain the qualified visual release `61add47a`, ledger 196 and earlier decisions. No shared environment transitions.

- [Live combat and environment](pass-08-09.md) · [Plan and evidence](battle.md) · [Release 7](living-world.md#qualified-release--december-29-2026) · [Rulings](../../rules/tabletop-continuation.md). Pass 7 qualified on 694f31a7. Under §25, 8 combines tactical play with automation and 9 covers perception and environment. Only the rebuilt Tabletop may run new combat. Keep all retired routes and historical actions closed.
- **Previous gate** Passes 8 and 9 qualified at [48f6fe33](battle.md#qualified-release--december-30-2026). Signed image, installed rehearsal and independent first selection verified. Ledger 196 unchanged.
- **Pass 10 checkpoint.** The website rollout and subsequent navigation corrections are qualified.
- Historical Pass 4 baseline c43226aeb11cc84b78eb766d32ec4a1096c355cd. Ledger 194. All four hosted checks and installed rehearsal 52513294855 passed, verified signed image and updater first selection. See local tabletop-p4/release.md. On restart check actual Git, diff, jobs, latest section below and artifacts/phase0-convergence/tabletop-p6/local.md before resuming.
- **Changed paths** Continuation, audit links, master plan §26 and docs/rules. Original brief SHA-256 434a4e60c79ff3b02dcaf49ffd4f0c2708cc8e6550dfc446f115c2889146de11.
- Historical pass numbers through the first three deliveries remain valid. Later historical labels are by subject under the §25 crosswalk.

| Current pass | Scope | Progress |
| --- | --- | --- |
| 1 | Audit and rule evidence | Retained. Dual inventory refusal explained and positive case verified in 5. |
| 2 | Navigation and website theme | Qualified `4b871398`. Favorites and richer pop-outs still tracked. |
| 3 | Preparation, mapless, communication and Chronicle | Qualified below. Independent review open. |
| 4 | Concurrent play, access, recovery, roll policy and pause | Qualified at c43226ae. |
| 5 | Server-only simulation and continuous Initiative | 31 isolated cases after continuation. See evidence and remaining source limits. |
| 6 | Conditional 6A preview, later equipment, map travel and movement | Delivered with 5 at b09122aa, Maps and Creatures at 59408b2a. |
| 7 | Live interactions, merchants and improvisation | Qualified 694f31a7. See living-world.md. |
| 8 | Tactical play and automation | 8A–D implemented. All 24 functional cases checked, 40 groups in the optimized combat rerun. See battle.md. |
| 9 | Visibility and environment | 9A–D implemented. Integrated adventure, 22 environmental checks and mapless weather exercised. See battle.md. |
| 10 | Traditional tabletop qualification | Authorized, including the live sprite correction. Follow the implementation register. |
| 11 | Blueprints and authored progression | Not authorized. |
| 12 | Unattended and publication qualification | Not authorized. Store stays outside. |

## Historical overnight work through c43226ae

Original restrictions and pending jobs here are historical. See the continuation below.

## Pass 3 gate

[Implementation and verification](preparation.md) · [Published source](https://github.com/Revty79/serrian-tide-website/commit/d6221d492e59c1cfbf767d37e3c57d0cdedfed84) · [Validation](https://github.com/Revty79/serrian-tide-website/actions/runs/52458385618) · [Recovery](https://github.com/Revty79/serrian-tide-website/actions/runs/52458385557) · [Ubuntu](https://github.com/Revty79/serrian-tide-website/actions/runs/52458385592) · [Publisher](https://github.com/Revty79/serrian-tide-website/actions/runs/52458385615) · [Installed updater](https://github.com/Revty79/serrian-tide-website/actions/runs/52473144667)

All passed against `d6221d492e59c1cfbf767d37e3c57d0cdedfed84` after the initial `522c2b4a` refusal for a stale table count. Independent signed image `sha256:03fe64c606eeeb1c0988a2950646fa2464da82e33e3543a457f815f7d6e03ead` matched the exact publisher and selected first. Installed 173-to-193, backup, decline, crash, foreign-client refusal, rollback, recovery and repeat passed. The 192-to-193 populated rehearsal added six new tables through 0192. No shared migration occurred. `2d22bdba` is an intermediate fixture only. Baseline is 3,357 units, 650 focused checks, nine bootstrap checks, two isolated database suites and 27 development / 36 optimized groups, 39 captures. Historical early stream closures numbered eight and thirteen respectively. See local `artifacts/phase0-convergence/tabletop-p3/release.md`. Reproduce with the environment and commands in [preparation](preparation.md).

## Pass 4 checklist

- [x] Reconcile the release, preserve the source brief, historical plan and website theme rules, add §25, crosswalk and audit links.
- [x] 4A · Document a repeatable isolated table and one command with a G.O.D., two Players, outsider, two Scenes, last item, private handout, real authentication and normal UI. Map all publishers, polling, actor guards and transaction boundaries.
- [x] 4B · Server scope, lock order, stable receipts, conflicts, stale response and draft safety. Synchronize membership, entry, roster, late join, transfer and exit, authorized notes, handouts, rolls, checks, requests, equipment, commerce, awards and closeout. Reauthorize on restart, sleep, missed events and role loss. Audit stale windows, media, ghost clients and resource cleanup. Keep membership, presence and readiness distinct.
- [x] Q12 · Session and per-Player physical policy, attributed manual results and optional confirmation. Check retries, pending choices and interrupted group responses. No invented timeout result.
- [x] Q13 · Roller grants to selected participants or everyone with revocation. Exact original percentile, ledger, correction, G.O.D. access and secret isolation including updates, counts and companion windows.
- [x] Authoritative pause · Commit-time serialization and stale generation checks through resume, explicit scope, permitted inspection and chat, no role promotion. Verify conflicting writes, pending choices and revocation.
- [x] 4C · Split party and focus, last-stock race, lost acknowledgements, delay, disconnect, restart, removed access and two, five and twelve concurrent people. Report role counts, real versus simulated clients, timings, errors, resources and listener cleanup. Preserve a fast smoke check for later passes.
- [x] 4D · Distinguish between-Session conversation, per-Session Scene chat, DMs and events. Test two gatherings, two Campaigns, late/revoked access, bookmarks, canon, XP once, withdrawal and early stream closures. Evaluate secure browser voice, signaling, authenticated rooms, traversal, relay/cost and controls with text fallback. No shipping voice.
- [x] Qualify types, lint, units, PG18, migration, recovery, browser, optimized build and retirement locally.
- [ ] Publish ordered stage commits and verify combined signed release, updater selection and installed-command rehearsal. Keep raw artifacts private.
- [x] Track Character favorites and expanded synchronized pop-outs separately for 6–7 and qualification by 10. The baseline offers workspace shortcuts and a read-only results companion only.

## Pass 4 evidence in execution order

- **Local only** 0193_tabletop_live_decisions adds one empty history table. SQL SHA-256 `b08f3b8197376656612f3cb19e9da7e1a57362de49023cb6c587a8438df22e36`. The 19 bootstrap and account lifecycle checks passed. With `node --conditions=react-server --import tsx`, run `scripts/guided-schema-disposable.test.ts`, `scripts/guided-transaction-disposable.test.ts` both with and without `--pass-three`, and `scripts/atlas-v2-upgrade-recovery-disposable.test.ts`. All passed with owned PG18, including 193 and 173 to 194, failed approval, writer refusal, DDL rollback, lost acknowledgement, populated 168 full restoration and 409 original tables plus 44 additions. The candidate still needs the full working app, hosted and signed rehearsal.
- Initial baseline and test plan in the private local note. Active server actions already route through the Session, Scene, roll, request, shop and Character writers. Free rolls had a payload-blind retry key. The live route captured membership at connection time and forwarded parent IDs. The existing listener, heartbeat, coalescing refresh, chat and ledger are retained. Verify periodic authority, opaque notifications, restart recovery, stale drafts and cleanup.

- **In progress** Live decisions, shared withdrawal checks in `tabletop-multiplayer`, G.O.D. and player workspaces, request, commerce, roll, equipment and Session actions, live route and browser harness. Unpublished. Use Windows PowerShell `$env:SERRIAN_TABLETOP_PASS_FOUR='1'; $env:SERRIAN_TABLETOP_PASS_THREE='1'; $env:SERRIAN_TABLETOP_REBUILD_AUDIT='1'; $env:SERRIAN_RESTORATION_PASS='M'; node --conditions=react-server --import tsx scripts/atlas-convergence-disposable.test.ts`. M smoke, R recovery, E full development, F optimized, N optimized multiplayer and Q scale. Never run two browser stages against one checkout concurrently. Reuse only when the harness matches every actual production input.
- Intermediate checks only. 3,185-root type check passed after adding missing null state for an empty Reader. 655 focused tests passed after extending the withdrawal-source test to follow the shared function. The first M observer timed out by looking for inputs inside a heading. Corrected M passed five groups with two signed-in Players, one G.O.D. and excluded nonmember. Split, focus, transfer, confirmation, selective 47, two-window withdrawal, pause, concurrent limited-stock purchase and retry passed. Two early stream closures around navigation, and two gameplay listeners per Player window before the shared console correction. Recheck latest source and termination separately.

- [Pass 4 implementation, walkthrough and isolated commands](live-table.md) · [Voice feasibility and 2/5/12 cost assumptions](voice-feasibility.md). No audio capture or provisioning. The 655 checks and both PostgreSQL shop-commerce and Campaign skills suites passed on the in-progress code. No owner acceptance.
- Intermediate R passed five groups at `ba16ed9fac223c627d314937809df42b244d04e48dd9f84e7437e4f8ca6029b3` with zero remaining listeners. Recovery took 12,572 ms for a cold development app restart with one resolved and one pending entry. An aborted response retried once, silent role loss cleared both windows and the delayed old play request failed at commit. The first R observer read an option's accessibility state instead of its native disabled flag. The second selected one recipient at a time in the one-recipient mode. Both were corrected. Later source adds a friendly stale-state reply, a delayed-read race and a correction replay. Repeat M/R on the final code.
- First full E had two Live status labels when the nested equipment form shared the console's EventSource. The console is now the sole announcer. Keep the original strict test. See local dev-two.log for the repeat. Initial 3,189-root compiler check passed before the last equipment and browser updates. Record final tests after stabilization.

- Second development E found a stale G.O.D. free-roll call bound to an unfinished Encounter returned a generic refusal. No write occurred. The old-signature guard now checks the claimed Encounter under owner authorization before refusing and the original retirement test remains unchanged. Also refuse malformed Character lists instead of broadening an invalidation to the whole table. Capture failed browser requests and early closure times in the private transport receipt.
- Intermediate compiler passed all 3,189 roots before these last corrections. Keep separate from final validation.

- Development M passed five groups on input `e3408b69c1abf9b4b17fc04e740b727f29950f8bac2cf75199771526e15b99f9`. Two concurrent Scene messages remained separate. A retried 47 kept one original and one 46 correction with private attribution and visible withdrawal in both windows. Seven credits changed hands once for one remaining chart. Three listeners at checkout, zero after closure. Reviewed five screenshots.
- Development R passed six groups on `2bcd433e20a2dd3a838ef2c9d26507a60c5678fa6c9f4ffa6cf4065da191e8ab` with additional test observers only. Reviewed group, restart, reconnect and presence screenshots. A dropped successful response could retry without duplication. Replacement took 14,910 ms with one outstanding group reply. Lost authority cleared both windows, an older refresh preserved the new message and draft and a delayed command failed after pause and resume. Five early server closures occurred 4–365 ms after aborted live stream requests. All live listeners were released. Lint exited 0 with the inherited unused LoreFamily warning. No hosted result for this work yet.

- Development E 27 groups, clean optimized F 36 groups on the same input as R. Both verified 78 compiled combat refusals, eight mixed paths, 43 unchanged legacy tables and no client exceptions. F build `LfBzqMhzkCcLUiIk8KN26` includes web compilation and generated route types. Confirmed active gameplay, cross-Campaign denial, Campaign, Commons DM and Session separation, late join, Chronicle and once-only awards. Captured 38 development and 39 optimized screenshots. 12 and 17 early closures respectively within 345 and 93 ms of a component or EventSource cancellation. The separate 38 Chat foundation, membership and service cases passed in a new PG18 cluster migrated to 194. Two initial Windows launchers retained a pipe at startup. Closed those isolated clusters, used detached standard streams for pg_ctl and kept both attempts. An empty cluster ran 37/38 because the legacy foundation case needs public.user. No shared DB or environment file used.
- Full unit attempt 3,361/3,362. The source test `live-session-revocation.test.ts` required exactly two authorization calls. The current route also checks queued events and idle connections. Require all three in order. Retain the earlier failed receipt. Correct the test after N and Q to preserve the input comparison with F. Final units still required. 655 focused checks passed again.

- N on the first F build passed ten groups with a 5,548 ms restart and no listeners left. First scale attempt was interrupted with one committed line, waiting at Playwright `response.finished()`. Closed only the headless child for this fixture. Its cleanup confirms zero listeners. Network records show two old test font-cache URLs returned 404. Pass 4 now uses the standard Next font build. An explicit request-finished deadline, independent sender/peer reads and a frame deadline replace the hung observer. Keep this attempt separate from measurements. No changes to the website for these test fixes.
- Revised the authorization test to require all three checks in order including revocation before processing a queued refresh. Repeated `npm.cmd run validate:unit` passed 3,362 tests in 447 feature files with exit 0.

- Q on the clean build initially timed out twice on the browser request-finished signal. The captured rows and screenshots showed both messages on both clients and a cancellation after delivery. The final run requires a new visible sender confirmation plus HTTP success, row uniqueness and each viewer. It passed three groups on `87fbf531c3267ec1697669c75154c0eedf5d8e7123e37a9fe18d2738694d56a2`. Full measurements and cancelled responses in [shared table evidence](live-table.md#measured-scale). At 2/5/12 connected accounts, p95 peer observations 824/838/1,371 ms and p95 reconnect 322/832/1,338 ms, zero remaining streams. Three screenshots reviewed. No claim about remote or physical play.

- Final clean build `_yqK93esU_i3Im8T_uAgZ` with normal fonts compiled and passed the website compiler, Q 3, F 36 and N 10 groups on matching inputs. F had 18 premature closures within 119 ms of a cancellation, N six within 9 ms, Q zero. N recovered in 5,443 ms, three streams to zero. Full typecheck repeated on all 3,189 roots, final changed-file lint clean. Raw receipts and the 97-capture private gallery are under `artifacts/phase0-convergence/tabletop-p4/index.html`. Preserve earlier partial attempts. Local checkpoint only. The combined release requires exact hosted validation and installed updater proof. Owner review remains independent.

## Pass 5 checklist

- [x] Record inventory refusal causes separately and demonstrate successful custody. Preserve all historical failures.
- [x] Reuse the Initiative engine, signed allocation, discrete Round, earned and elapsed costs. Preserve evidence through departure, two resets, restore and return.
- [x] Authenticate distinct controllers, seal choices, retain interruption and replay state, keep separate encounters and prove retry safety.
- [x] Isolated board, canonical percentile pair and resource tests with original rule functions. Preserve source gaps.
- [x] Trace Rowan and Mira, Hold and affordability, denied authority, blocked rulings, defensive windows, ties, spells and equipment. Document remaining owner questions, test matrix, release and local checkpoint.
- [x] 6A analysis only. Material rules remain open.

Local results under `artifacts/phase0-convergence/tabletop-p5`. Run `node --conditions=react-server --import tsx --test scripts/tabletop-simulator.test.ts`. 18 tests passed including both actual sign-ins, sealed decisions, departure, saved defense, replay, fractional path, correction history, resource safety and the fixed sequence. The first static dependency check failed to resolve a directory barrel. Walk actual index files as well as direct modules. Isolated PG18 command `node --conditions=react-server --import tsx scripts/inventory-containment-disposable.test.ts --tabletop-custody` passed three TAP cases. Both historical commands rejected Combat — Coming Soon. Outside combat, one legal command succeeded and replayed with one audit. Retain Pass 1 failure. No live caller. [Source matrix and replay](simulator.md) records 019, 037, fixed trace and independent tests. 1,035 focused regressions, including all 180 retired calls in six role states, and targeted lint passed. Final types passed all 3,194 roots, units passed 3,362/3,362, final changed-file lint and 18 simulator scenarios passed. A new isolated production build after sharing ordinary arithmetic passed 36 groups, 78 stale denials, eight mixed paths and 43 unchanged legacy tables. Input `0530231fbebd6614a2152f01d9db4f910431a09cc78449aadc8386f8b6ebd5a6`, build `j44f1DJy6xPCCEqN51U86`. 16 early closures within 150 ms of observed cancellations, no client errors. Later changes to stand-alone simulation carry review and tests are covered by the final types and isolated rerun. The browser results apply to unchanged web paths only. The gallery now includes 39 additional regression captures. Hosted publication still pending.

## Earlier Pass 6A · audit only, superseded by the continuation below

- [x] Checked the [three Atlas blockers](atlas-preview-audit.md) on the Pass 5 checkpoint. The existing reader checks World access, rejects an old ordinary revision after a new head and cannot restrict the entire artwork delivery path by Session and Character. 95 existing contract checks passed. No new map reader or live data exercise. The only changes here are this checklist, the audit and the README link.
- [ ] Future dependency only. Resolve the simulator rulings and obtain an approved grant, exact pin and restricted artwork contract before exercising separate Player and G.O.D. views. Preserve mapless Sessions. No further implementation in this assignment.

## Earlier conditional checks

5 requires the entire 4 gate. Preserve authoritative evidence, unresolved timing decisions and the historical denial matrix. Follow the assignment's eight simulator checks including departure over two boundaries, signed balances, per-step fractional rounding, split clocks, two authenticated writers, deterministic replay, real source functions and inventory rejection causes. No live writes. 6A requires verified rules, permissioned pinned map and artwork, current entitlement checks and safe redaction. Fail closed at any missing grant. If material rules are unresolved, analyze only. No 6B or 7. Keep separate commits, release receipts, unresolved decisions with concrete gameplay examples and an owner walkthrough.

## Pass 5 completion and Pass 6 continuation

- [x] A · Record all five rulings before implementation. Updated the master plan, decision register, Initiative and combat rules, historical links and summary. Baseline matches origin/main. Remaining gaps include effect-specific awareness, a numerical Round fraction where no shared value exists, unresolved source values, posture and forced motion. Never infer them.
- [x] B · Test unlimited signed carry, paralysis, recovery, unfinished and released effects, trajectories, escape, interrupted steps, sequencing, conflicting and independent completions, persistence and retries. Keep legacy and live combat closed.
- [x] C · Verify grant, pin, ordinary projection, media, revocation, updates and compatibility with two accounts, immutable source and rollback. Use isolated databases only.
- [x] D · Authorized mapped Quick Start, equipped sprites, camera and free roaming, server validation, transitions, recovery and privacy. Compare both presets and scoped appearance with screenshots. Preserve existing mapless multiplayer.
- [ ] Release · Run repository regression checks and upgrade proof from 194 as applicable. Verify signed combined publication, updater selection and actual installed rehearsal. Independent owner review separate. Stop before 7.

### B · Isolated simulator checkpoint

31/31 scenarios, isolated TypeScript and affected ESLint passed. [Evidence and limits](simulator.md). Changed tabletop-simulator continuation, encounter, service and scripts/tabletop-simulator.test.ts only plus audit docs. Early failures retained in tabletop-p6. Require explicit closure of held actors and use an actually open ally response window. The original whole compiler run caught BigInt syntax and union discrimination. Replaced literals with supported BigInt calls and split revoke into its own command type. Fresh focused compile passed. Whole repository rerun required on combined input. No live combat.

### C · Storage

0194_tabletop_map_state appends one empty Campaign-scoped table. SQL SHA-256 6b4e0ce7e576ee2ef4787d21e1bdf8caecee191ac4254b7ce25be266dea6ea3b. Reviewed metadata, bootstrap prefix, guided plan, lifecycle scopes and A5 fixture updated. 19 bootstrap and account checks, exact schema, populated 194 and 173 → 195 passed, including foreign clients, bad approval, transaction rollback and exact no-SQL retry. Populated paired 168 → 195 restoration retained all 409 tables and 45 additions. Run scripts/guided-transaction-disposable.test.ts with --pass-four for ledger 194. Local receipts under artifacts/phase0-convergence/tabletop-p6. No shared migration. Full hosted proof outstanding.

### C · First browser proof

Prepare, Session launch, PlayTable, the protected /api/tabletop/atlas route, Worlds publication and the tabletop-map services use the new table and Atlas history. A3 exited 0 with five groups in owned StrictMode and PostgreSQL. The G.O.D. approved 32 × 24 at 3 ft, bound a live Scene and saw two Characters. Player scope, preview, private layers, fog, cross-account refusal, direct raw media/history/window denial, exact hidden-frame zeroes, paired missing/restored artwork, original equality and v1 after v2 save all passed. Withdrawal blocked board, media and reconnect. Preserve A1 selector timeout and A2 incorrect expectation for a marker correctly shadowed behind a wall. A3 asserts that shadow and checks the public marker in line of sight. Also retained type and link lint corrections. No shared data. Next verify actual Campaign World behavior, then movement, equipped sprites, Quick Start and full release proof.

### C · Campaign independence

A4 exited 0. Six browser/service groups passed in scripts/tabletop-map-journey.ts. Added a real second World, source release and independent Campaign continuity. The owner saw the later release without a pin switch. A nonexistent revision and Player approval were denied. Local draft stayed isolated. Explicit publication advanced the Campaign, then a width change retained the safe pin. No page errors. Retained aborted stream diagnostics during navigation/teardown, including a Next destination closed warning after final response. Focused compiler and lint passed. [Contract and limits](atlas.md). Still need D and final regressions, themes, release, signed updater and stop before 7.

### D · First traversal and new queue

Implemented single-step free travel, line-of-sight click routes, both diagonal flanks, current occupancy, pending decision and pause interlocks, reciprocal links, focus and preview, placement, grid and distance/range/rectangle measurements under tabletop-map. No Initiative cost or tactical execution. Added authorized flattened Character composition from the appearance and actual equipped item services. Withdrawn and missing access remains unavailable.

B1 reached movement, independent travel, pause and reconnect but failed on a stale setup stamp when binding another Scene. Preserve refusal. Setup now reads the current stamp. B2 proved direct composition changed with wielded state but failed to display the lazy image inside its initially hidden wrapper. Changed to eager loading and wait for rendered canvas. Fixed the scoped Sharp type failure. Neither run qualifies. Recheck browser, themes, full regressions and release. Owner queued Pass 7 behind successful completion, installed-updater rehearsal and reporting of this assignment. Do not begin it before that gate. No Pass 8.

### D · Browser and regression checkpoint

[Playtest and limits](mapped-play.md). B3 corrected a browser-only test helper scope. B4 passed 11 groups, B5 passed 12 including explicit placement and preview. B5 development input 2a573ff37ba0054685f2d4852d9c218a557dc1b2e804b64c167c05393575a38f. E1 passed 27 earlier development regression groups. Tested physical wielded state, rendered frames, cross-user denials, navigation, out-of-sight removal, both presets and custom scope, 390px emulation, measured distance, linked maps, admissions and closeout. Server lock applies across active combat and Initiative. G.O.D. general pause remains available during social play. No live simulator. Some canceled stream diagnostics persist at navigation. Gallery generation uses local tabletop-p6/gallery.cjs.

All 3,215 TypeScript roots and 31 simulator cases passed. Five new travel and rotated image tests passed. First full feature run failed 3/3,367. Reordered PlayTable attributes to meet both existing screen contracts, replaced the sprite shadow literal with the shared variable, and use --st-page for fog. 38/38 affected tests passed unchanged. Requalify final source, including a fresh optimized build. The first optimized build began on the prior inputs. Do not transfer its results. No publication yet.

### D · Corrections

Full rerun passed all 3,367 tests across 448 files, all 3,215 TypeScript roots and focused lint. The earlier optimized F1 input matched B5 and passed 36 groups. The O1 reuse guard refused a changed workspace after the template and theme correction as intended. No earlier build is release evidence. F2 rebuild started on final application inputs. Typed files include mapped-play and security services, the shared shell, controls, access events and the browser journey. Updated notes follow in the final qualification record.

### D · Local verification and publication checkpoint

Implemented in 7ffbf6e3803200b15aa83058ce462635778ea4a9. Corrected input 7b1a2d733cc13dea73f24debcb6370dd33d453bc4391848d310997be8494b7ff produced optimized build RzK3L2ONTLWHIhd7sPcG9. F2 passed 36 groups including 78 stale combat HTTP refusals. N2 passed 10 multiplayer groups on the same build. O2 passed 12 but a screenshot preceded drawing. A capture-only change now waits for a ready canvas, sprite, animation frames and pixel variation. Checked source and reused the exact same build for O3, 12 groups passed again, observer input 2fcd7901cf45902a2ad2c8a50a4ab9336657581677edfb0244c685bbe0529629. No client errors. Optimized F2, N2 and O3 logged 20, 2 and 3 early stream closures respectively, all within 150 ms of an observed cancellation. Some development closures have no correlated cancellation. Preserve warnings and failed checks. Full lint passed with one existing unused LoreFamily warning in scripts/worlds-stories-checks.ts. Observer-only type and lint also passed. Local gallery at artifacts/phase0-convergence/tabletop-p6/index.html contains 117 synthetic captures, excluding two premature development frames. Reviewed placement, Player and preview, split focus, mobile viewport and theme captures. Device, artistic and owner acceptance remain independent.

This is a pre-publication record. Check the exact GitHub main source, required jobs, immutable image, installed acceptance and the local tabletop-p6/release.md receipt before treating it as eligible. No shared DEV or Production migration, restart or deployment. A later Pass 7 commit can record that prior source's delivered results without changing its identity.

### Prepare → Maps · owner correction during hosted qualification

The owner found the separate Campaign maps toolbar action hard to discover. Provide Add World map directly on Maps, including before a Session exists. Use a saved, authorized Atlas version with the existing Campaign approval and manual update safeguards. Populate title, dimensions, scale, layers, terrain, structures, travel links and a suggested entrance from Worlds. Keep editing in Atlas. Only the G.O.D. may review linked information. Retain separate permission, stock, NPC origin, draft and visibility decisions. Simplifying the broader Campaign World setup is a separate later usability priority.

Changed Tabletop workspace, Preparation navigation, map adoption/review, read, write and publication services and the isolated harness. On a disposable prefix through 0193 (194 entries) MAP194 passed Prepare, Session record, mapless reads and refusal of forged map writes. On the 195-entry schema CAMP first run passed 13 groups through the rendered Maps panel and mapped play. Gallery separate from b09122aa. More coverage of World relationships and adding a map before creating a Session is underway. The missing-table incident was consistent with lag before the additive 0194 upgrade. Subsequent read-only DEV verification found 195 entries and the Prepare query succeeded. No agent-applied migration or restart of shared services.

### Maps review and World features · verified locally

- Prepare → Maps → Add World map also works before the first Session. The G.O.D. sees the approved geometry, visible layer count, artwork, marked walking rules, accessible structures and transitions, current linked town, place, shop and ordinary contacts in Worlds. World-to-Campaign mappings enable explicit private Session preparation with the original Town or Shop record. No name matching, automatic money/stock changes or new Character records. Directory names and roles are current at review time. Lists are limited to 300 places and 300 contacts with a link to Worlds. No change to source, release, acquisition or Player permissions.
- Three entrance tests and 3,370/3,370 feature tests in 449 files passed, alongside affected TypeScript and lint. Test input 7754d44aa651d7bd0d898a590cabee81c1a0d35b03c442ffb85c65b9ac934145 passed CAMP (16 groups), LINK (two repeated in CAMP), and MAP194 (one group) in separate isolated databases and authenticated development browsers. Checked keyboard, travel, withdrawal, inter-Campaign separation, browser history, private location preparation and reload. The linked Quay market retained a single mapping. Reviewed screenshots in artifacts/phase0-convergence/tabletop-p6/world-maps.html (21). Owner and device acceptance remain separate.
- Earlier refused attempts remain in the ignored receipts. The original test attempted legacy resident creation, corrected to a World Individual. Two navigation runs lost Maps to Overview on refresh. Closing the dialog now explicitly returns to its originating tool, and Back/Forward passed without instrumentation. The first large map test chose the wrong family and height. The corrected sparse World is 32768 × 16384. An initial Campaign fixture refused missing editor control. Its replacement acquires a genuine fenced lease. No bypass or change to those policies.
- This follow-up needs no migration beyond 0194. A missing map table leaves mapless work available. The normal installation and updater checks for the complete schema still apply. Source release and optimized build proof for these changes follow with the next combined candidate.

### Campaign Creatures · supplement audit

Owner supplement SHA-256 2f6f24a538be6b3fa6dd633e0d9f4f3c6851f5399695176ab34aff164bff1de2. Additive to ongoing work. Reviewed Campaign administration, creation, Race tree and selector, Skill gates, catalog-browse/ownership distinction, session and encounter participants, NPC snapshots, shop grants and exact resale, World gameplay, evolution and lifecycle. Resolve current creator authority separately from browse preferences and selected IDs. Preserve original definitions, existing individuals and historical state. Creator or existing authorized Campaign administrator only. No shared database operation.

- [x] Reviewed additive migration and tested populated transition from ledger 195. Existing Campaigns retain today's active official and creator definitions. Explicit empty remains empty.
- [x] Settings and creation panels, preview, variants, filtering, clear bulk scope and existing-use notice. Server-side checks and persistence.
- [x] New NPC, session preparation, World, shop, evolution and encounter paths. Retain historical and existing instance operations. Future random encounters, summons and scenarios use the same check.
- [ ] Isolated browser, permissions, upgrade, restart, regression, updater, release and reporting evidence. Preserve separate 5/6 verification and later Pass 7 queue.

### Campaign Creatures · persistence and new use

- 0195_campaign_creatures adds per-Campaign selection revision and exact Creature references at 196. SQL SHA-256 473a6b6682c7d8d60583e38a8d5d1d298a4eed5f9350503799c19a6e426da180. Drizzle schema, lifecycle, bootstrap, prefix, guided and deployment assertions advance together. No existing definition or history is rewritten. Disposable schema, 19 bootstrap/lifecycle tests, populated 168 paired recovery and exact 173 and 195 to 196 rollbacks and no-SQL retries passed. The 195 source distinguishes two creators, official, private and archived records. Logs in ignored tabletop-creatures.
- Shared Campaign service, Campaign form, tabs and actions, Session group and reinforcement materials, Encounter menu and spawn, NPC constructor, World import, generic shop grants and Evolution destination integrated. Replays, already created characters, exact resale and Return use existing records. TypeScript focus passed before adding the new browser journey. Shared migration, installation and deployment remain outside development operations.

### Campaign Creatures · native workflow and regressions

- Owned PG18, authenticated G.O.D. and Player, Chromium. CREATURE passed 8 groups on a development build with no page errors. Created all, some and none and compared exact IDs with the Encounter menu. Previewed a variant, searched, filtered and changed groups, verified archived references, same-Campaign use warnings, stale settings, private definitions and a Player denial. Reopened the actual Skill exclusion and Race choice. The in-play test retained a real NPC, group, participant, replay result, completed Session and master data. Three direct new-use requests refused. Prepare opened the same Campaign's Creatures settings in a separate tab. Re-enable survived an owned server restart without duplication. See ignored tabletop-p6/campaign-creatures.html and CREATURE/results.json. Desktop and phone-size browser review, no physical-device or owner acceptance.
- 3,370 tests in 449 feature files, exact Ubuntu prefix test, 6 ownership and 16 commerce cases, and 15 Evolution/Return cases passed. Generic listing and forged purchase blocked while exact injured resale succeeded. Both path selectors, a stale reviewed Evolution and an excluded historical Return were tested. New destinations require selection. Existing individual editing, references, payments and returns remain independent. Screens for future summoning, random encounters and scenarios do not exist yet. Use campaignCreatureWhere for discovery after authority checks and assertCampaignCreature at new use inside the same transaction.
- Retained failed runs. The first browser fixture had a playable Race outside its Campaign list. Added it through the real controls. A slow run clicked the unhydrated menu, corrected the observer. An early typecheck caught nullable option text. Campaign deletion preview omitted the empty selection header, now inventoried alongside its entries. Legacy tests used ownerless Race/Skills, an unselected newly published Evolution and a noncombat encounter to exercise the old combat refusal. Fixtures now establish correct ownership, prove the new destination stays unavailable until selected, and exercise noncombat versus real combat with the current exact refusal. No runtime fence was relaxed.
- Read-only loopback serrian_tide_dev observed 195 entries, exact final 0194 hash and timestamp, map table present and neither new table present. No migration, configuration or service change. Local 196 schema commit e0d56d82ba0b70b09b67ba7fa5a91d03c92bf5fb is the new source-built A5 test baseline. It is not a release.

### Campaign Creatures · optimized local qualification

- Optimized isolated Next build Ke-ZbxT3JnPu5msZ4aQt_ passed CRELOPT (8 groups) and WORLDOPT (16 groups on the same build) with 196 entries. No page errors. Four early stream closures on the map journey were within 4, 81, 2 and 8 ms of browser cancellations. Zero observed on the Creature run. Nine optimized captures at tabletop-p6/campaign-creatures.html. See world-maps.html for Maps. No owner or physical-device acceptance inferred.
- Exact populated 194 → 196 passed including refusal, rollback and no-SQL repeat. Verified all 195 DEV ledger entries read-only and compared the schema with independent PG18 reconstruction. Only 0195 pending at observation. Initial diagnostic import lacked database configuration. Corrected by isolating unused imports from the dedicated read-only connection. Owner handles shared DEV backups, writer pause and migration separately. No homeserver access.
- 11/11 master privacy checks with real settings and preview boundaries, plus the Skill server action suite passed. A newly published Creature must be selected first and a separate blocked Skill grant still refused. The optimized compiler caught a missing path version in an eligibility response. Restored the field and built afresh. New signed acceptance assertions seed a synthetic owner Campaign and Creature on the historical 173 database, then check identical IDs and selection on the installed candidate and repeat. The exact fixture SQL passed a local 173 → 196 trial. Remote verification remains required for this new candidate.

### Local Creature handoff

All 3,222 original TypeScript inputs passed after the fixes. Full lint passed with the existing unrelated LoreFamily warning. Focused lint on all remaining modified TypeScript and module files passed cleanly. Diff checks passed. Preserve the separate 196 baseline and ordered implementation. A signed release for the supplement, including the new actual installed migration checks, is still due. These local checks do not change the earlier b09122aa image or authorize a live installation.

### Pass 5 and 6 and both supplements delivered · Pass 7 entry

- b09122aac22e7935aefdd789e39d99ec4974794e passed validation 52577776647, recovery 52577776638, Ubuntu 52577776639, publisher 52577776653, installed 52598126257 (173 → 195). Signed digest sha256:3c39f5986b4611cb50152569f2215b5edf8a37e6e4251e6c9d638bdf1585df40. Independent updater selection first at qualification.
- Maps fc8ffcd1eb247fde3c893c85341eef3a2ebc4cb5, schema e0d56d82ba0b70b09b67ba7fa5a91d03c92bf5fb, combined 59408b2a927f1b127276d608401c80dc9bbc872e passed validation 52605136165, recovery 52605136250, Ubuntu 52605136295, publisher 52605136318 and installed 52623282788 (173 → 196, including original Campaign and Creature IDs and repeat). All listed jobs passed attempt 1. Signed digest sha256:f2e6ce0ac76a95360cb406b6196a9e9c8b20d54f6252cff971c87280c2e1e626, independently verified and selected first. Local reports and galleries under artifacts/phase0-convergence/tabletop-p6. Both reports delivered. Read-only DEV still at 195 on recheck with only 0195 pending. No installation or deployment.
- [Pass 7 plan](living-world.md) recorded before implementation. Govern all new writes with current authority, preserve the existing services and do not advance to Pass 8.

### Pass 7A · first focused checks

The [interaction register](living-world.md) tracks the command, map, custody, privacy and browser work. Focused TypeScript and nine initial tests passed. Browser, broader integration and release are pending. No additional migration at this checkpoint.

### Environmental interactions · 7A local

Eleven isolated browser and database groups passed, plus nine geometry, projection and travel tests. Focused types and lint passed. The [register](living-world.md) records failures, reruns, coverage and unresolved integration. An actual Scene close allowed normal owner inventory recovery. Keep the shared migration and deployment boundaries unchanged.

### NPCs and improvisation · 7B local

Ten isolated groups passed in PEOPLE, including scoped message history, actual Campaign NPC and Preparation save, reuse and bidirectional inventory. See living-world.md for failures and verification boundaries. Continue 7C and 7D, then qualify the combined source.

### Merchants and transactions · 7C local

The disposable commerce test and eight MARKET browser groups passed after a read-only lock correction. See the register for results, remaining tests and limitations. Ledger 196 is unchanged.

### Integrated town · development checkpoint

The development exercise reached all 22 steps and mapless play. An interrupted render during server replacement failed the overall gate. The controlled restart rerun recovered all state, then encountered the existing movement lock while visiting a shop. Retest explicit Leave Shop and the full optimized journey. Preserve ledger 196, the qualified 59408b2a image and all deployment boundaries.

### Pass 7D · local qualification

Eight optimized runs, 113 groups, 123 private screenshots, 3,374 unit cases and the disposable commerce suite passed. See [the full checklist, walkthrough, timings and failures](living-world.md). Keep the exact signed receipt in the delivery and local tabletop-p7/release.md. No shared migrations, deployment or live combat.

### Release correction · full production type coverage

See [Pass 7 release attempts](living-world.md#pass-7--production-compiler-correction). The current owner queue covers rebuilt combat and environment only after Pass 7 qualifies and is reported. The retired mutation surfaces remain closed. No shared operation, deployment or Pass 10.

### Pass 7 delivery and 8–9 entry

All five exact-source runs and independent signature and updater verification passed for 694f31a7. [Evidence and operator limits](living-world.md#qualified-release--december-29-2026). The owner received the report. The new [assignment](pass-08-09.md) authorizes 8 then 9. Preserve earlier failures and all historical records. No deployment.

### Queue after the combined assignment

The owner requested the visual upgrade immediately after the current work and before returning to Tabletop. Finish 8 and 9, all release checks and reporting first. Then use the qualified baseline for Visual Upgrade Pass 1 only. Read the supplied Serrian-Tide-Visual-Upgrade.md again (SHA-256 2d2f4ca98add36dd01312dba56958d32cca3e3096e8eb46597fc177d13f40a6a). The owner explicitly superseded the branch instruction. Work directly on synchronized main, including the reversible development-only /access dashboard preview. Do not create a separate branch or wait for routine confirmation after the current work. Refresh both repositories. Preserve donor artwork exactly and keep it unchanged upstream. No default rollout, database change, shared operation or deployment. Stop for owner review before any further visual pass or Tabletop work. Pass 10 remains outside scope.

### 8A · Timing and mapless authentication

Five browser groups passed in battle-dev-e. The clock and retirement suite passed 42 checks. Preserve the earlier failures and the exact Pass 7 release. Continue directly on main. No migration or release at this intermediate checkpoint.

### Dashboard brief update · December 29

Use the owner’s revised Visual Upgrade handoff (SHA-256 18fd6161b1040b182783ba869aa92509ff1db83ee317eab2f1146182c3f7c932) together with the direct instructions above. The unchanged boilerplate about a branch and waiting does not change the owner's explicit choice of main immediately after the current work. This is Pass 1 only. Preserve the current compact libraries, details, editors, tabs, filters, controls and spacing in every visual pass. Do not import long Race or Skill screens. Compare original Race and Skill lists, details and edit windows for matching desktop and mobile layouts, tab and control positions and scroll dimensions. Restrict animation and CSS to the dashboard. Keep the opt-in off by default and verify that disabling it restores the original dashboard. Keep visual commits individually reversible after the Tabletop release. The donor review reference in the earlier brief was 3428b1d2fd3da7ae8f0aa4af60ba995f84c63db3. Refresh both sources before implementation.

### 8B · Path and grapple checkpoint

See [battle.md](battle.md) for the four-group mapped development browser run, the 45-case suite, the focused compiler and lint results, and the pending regression list. Continue directly on main. The revised visual pass stays behind the current combined qualification.

8B · See battle.md for strike-a, dodge-a and align-a. Remain on main. No shared changes.

8B · See battle.md for miss-a, abandon-a, friend-a, swing-a, adjudicate-e, tied-a and earlier refusals. Focused types, lint and 45 independent checks passed. No migration or publication here.

8B · FIRE and LOAD browser receipts, including the stale form refusal, are in battle.md. Retain the earlier attack and recovery evidence. No migration, deployment or publication.

See [inventory](battle.md#8b--inventory) for the wielded-copy refusal and independent drop and draw checks.

See [spell and item targets](battle.md#8b--spell-and-item-targets) for the cast guard correction, refusal checks, isolated settlement and initial browser proof.

See [missing costs, checks and Creature reach](battle.md#8b--missing-costs-checks-and-creature-reach). Two browser test issues and the next run recorded with that evidence.

See [intervention evidence](battle.md#8b--intervention-authority-and-settlement) and power-ui-c.

[Unarmed evidence](battle.md#8b--standard-humanoid-attacks) includes permanent anatomy and override checks.

See [conditions](battle.md#8b--conditions-and-independent-applications). The next focus is 8C, with §8 still open.

8C · See [delegation and bounded progress](battle.md#8c--delegation-and-bounded-progress). No shared service, migration or release change. The visual update remains queued on main.

8C · [Saved Character corrections](battle.md#8c--corrections-for-saved-characters). adjust-ui-c passed. Next 8D. Visual preview after the current assignment on main.

8D · [End and rewards](battle.md#8d--end-and-rewards). award-ui-d passed. Keep the visual preview queued on main.

8D · [History and outstanding firing correction](battle.md#8d--history). Preserve burst-b. No shared service change or release. The visual preview stays queued on main.

8D · Reversible suspension, intermediate defense, continued fire, abandonment after combat and crossing attacks. See battle.md, including prior failures. No schema or shared changes.

8D · 22 successful local browser journeys across the incremental work, 78 groups. See battle.md for the section 8 crosswalk, prior failures and outstanding verification. New higher Holding response and visibility controls verified. Main only. No shared operations.

9A fog-ui-a and 81 focused tests passed. See battle.md for receipts and the retained fixture refusal. Ledger unchanged.

9A committed as 0576be48. 9B light-ui-b verified carrying, switching and personal dark sight on the owned website.

9B at 7afc1316. 9C private checks and separate visual responses passed, including veil-ui-a and the mapless concurrency exercise. The updated progress and tests are in battle.md.

9C at a63e7665. 9D receipts and limitations are in battle.md. No database migration or shared operation.

- 0e922380 corrected hit location 0. See battle.md for the compatible publication test and retained attempts. The dashboard change remains queued behind 8 and 9.

- 0da49f05 added compatible placements, map label layout and owner Return to combat. TOWNLIVEOPT 24 groups, Q all sizes, O, DOOR and all five environmental journeys passed. See battle.md.

- p9-r1-n exposed the stale transfer. Three deterministic PG18 interleavings and p9-r2-n passed. No permission or timing gate was weakened.

- Optimized N with overlapping transfer 11 groups, integrated adventure 24, ten combat runs 40, measured scale all sizes and corrected F 38 passed. Final targeted compiler, changed-file lint and 89 focused tests exited zero. See battle.md. No shared transition.

- Preserve failed validation 52735573553 and publisher refusal 52735573481. Correction runs the original server-only memory assertions in a child. All 458 feature files retained.

December 30 · [Final 8 and 9 evidence](battle.md#qualified-release--december-30-2026). Earlier failed validation and publication timeout retained. No deployment.
