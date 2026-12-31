# Phase 11A · Private adventures

[Status](STATUS.md) · [Original qualification](pass-10-qualification.md) · [Tabletop plan §§14, 24–26](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md)

See the [revised register](revised-phase-11-register.md) for later authorization and security changes. This report describes the original 11A release.

## Starting point and audit

On December 31 the clean local and remote main tips agreed at d3e779e483832d7f84240171256e6c8e53ad8468. Validate conversion 52889496209, environment recovery 52889496241, Ubuntu 52889496253, publisher 52889496351 and installed updater 52914482843 concluded successfully. Retain that image, earlier failure records and 61add47a. Owner acceptance, installation and physical multiplayer playtesting remain separate. No shared service or database work. Only 11A is authorized.

Prepare loads the G.O.D. workspace and director, then the Heavens Tabletop workspace selects a panel in Convergence preparation. The existing planning controls store campaign-scoped materials, a planned opening, Scene and Encounter metadata. Launch handles transitions, roster and admission. The 196-entry compatibility catalog has no owner-scoped Adventure library or immutable application manifest. No existing Blueprint command was found. Preserve that planned/active distinction and all 10A motion and combat behavior.

| Work | Proof required |
| --- | --- |
| Private authoring | Save a title alone, reopen, link and reorder Scenes, branch and return, reject concurrent edits, remap copies and restore an archive |
| Selected Prep | Project only reviewed fields from authorized content. Check played records, manual facts, availability, hidden data and separate Player responses |
| Use in Campaign | Reuse normalizers, preparation, map authority and native planned records. Check atomic rollback, repeated clicks, stale dependencies and independent copies A and B |
| Compatibility | Additive clean and populated rehearsal, disposable browser adventure, improvised regression, owner guide and exact-source checks |

## Boundaries

Use owned fixtures. Do not touch the other website, shared DEV, live accounts, Production or backups. No triggers for adventure events, automatic quests, publication, selling or Phase 11B.

## Storage checkpoint

a66c0f61 introduces 0196_private_adventures after 0195_campaign_creatures. Ledger 197. Three new tables hold the owner and draft head, immutable revision documents including private handout derivatives, and Campaign instances linked to one native Session and exact revision. The trigger rejects changes to stored revisions. Old Campaigns require no rows or backfill. The paired backup already contains these database records. Published map assets stay under existing World rights and recovery roots.

Disposable PostgreSQL 18 passed a fresh install and a populated 196→197 guided upgrade including independent paired restore, rejection of foreign clients and wrong approval, rollback after a late migration failure and retry after lost acknowledgement. The initial bootstrap check failed on a stale count. After adding the new count and retaining refusal of unknown tags all nine checks passed. Keep older ledgers and 0195 unchanged. At installation use an updated, qualified installer, current paired recovery and the normal owner-approved guided workflow. A code revert cannot remove schema or restore older content. Before commit use transaction rollback. After commit keep writers fenced and follow the verified compatible forward recovery or separately authorized paired restoration. No manual SQL or automatic restore.

fc7f866b pins Next and eslint-config-next 16.5.3 plus better-auth 1.7.1. The first lockfile-only regeneration encountered npm 12 remote-tarball handling. Verified registry-only tarball URLs and integrity fields before the fresh install in a disposable directory. No persistent npm policy change. The independent installed test uses this same-schema source for its fixture. Keep the signed previous release and actual target inspection separate.

## Evidence in progress

The first optimized run passed build, type generation and 4,413-file production typing. Its exact-label observer failed to read the populated notes field after reload. The screenshot showed the persisted note and a misleading Session status beside Adventures. Scoped the status to Session panels and adjusted the observer. The next desktop capture exposed a test-only shadowed browser document. Renamed the fixture variable. Keep both receipts under the timestamped MERCHANT directories.

## What changed

The Prepare panel loads Adventures on demand. It needs an owned Campaign context and no Session. A title creates revision 1. Each explicit save, archive or restore creates an immutable revision. Archive leaves the Campaign copies intact. Two tabs can recover divergent edits into a new draft. Ordinary navigation uses the existing dirty draft guard. There is no promise of recovery for unsaved device data after a crash.

- src/features/tabletop-adventure/model.ts and outline.tsx define one private format, local cast and Scene IDs, ordered and optional links, typed fact defaults, chapters and attached plans. The same Creature may have several independent groups. Duplication assigns new local identities and rewrites the internal references.
- actions.ts and service.ts obtain the signed-in identity and enforce G.O.D., Campaign ownership and draft ownership inside serializable transactions. Player preview serializes just the public introduction and recommendations. Private versions and facts have no player or search endpoint.
- sources.ts projects an explicit selection again at import time, compares it with the review and stores no source roster. NPCs contribute reusable role names. Shops contribute descriptive setup. Planned Encounters, private materials, eligible handouts, reward proposals, Creature groups, published references and reusable check instructions have their own allowlists. Played Scene notes, combat outcomes, player-linked notes, active assignments, stock, money spent, purchases and check results are excluded. Authors must review the words and images they choose. There is no classifier to detect a spoiler in an ordinary description.
- install.ts rechecks the destination, dependencies, duplicate count and requested version. Native preparation writes and the instance receipt commit together. Map references require the same accessible published revision. Maps remain manual at launch, under current publication permissions. Compatible local NPCs are optional casting choices. A chosen shop enters native prepared shops. NPC admission, shop entry, real check requests, movement, rewards and combat stay under the existing live controls. There is no portable live NPC, market inventory or active check copy. Missing dependencies need resolution before confirming.
- tabletop_adventure, tabletop_adventure_revision and tabletop_adventure_instance are additive. Deletion planning accounts for private ownership and dependencies. A Campaign's instance belongs to that Campaign. Its draft owner and the other Campaigns remain independent. Do not transplant this ledger to a separate codebase. Integrate the domain and permission checks with the destination's schema and generate a migration there.

## Dependency review

The previous lock resolved Next 16.3.2 and Better Auth 1.7.1. See the [November](https://github.com/vercel/next.js/security/advisories/GHSA-pc58-hwjq-p385) and [December](https://github.com/vercel/next.js/security/advisories/GHSA-rq6j-fh97-5944) Next.js advisories. Local lockfile audit with npm audit --package-lock-only --omit dev after the update lists no Next.js finding. Nine package entries remain, one critical, two high, five moderate and one low, including inherited dependencies. No live server inspection occurred.

Keep the owner's explicit 1.7.1 pin separate from security approval. Review the [OAuth proxy](https://github.com/advisories/GHSA-r4xp-prcw-77qf), [Magic Link](https://github.com/advisories/GHSA-965c-763c-88jm), [phone](https://github.com/advisories/GHSA-q747-mqgr-4gh7) and [PostgreSQL rate limit](https://github.com/advisories/GHSA-44jh-23m7-hpcf) advisories. src/lib/auth.ts registers username and password recovery, without the three named sign-in plugins. Review rate-limit storage and test a supported patched version separately. Review [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) and [source-map-js](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) as well. Package flags alone do not establish exposure or exploitation.

## Reproduction and investigation

Use independent temporary directories, empty private roots and fresh PostgreSQL 18 databases. Keep actual .env files out. Run the tests serially for overlapping browser or build resources. The local logs under artifacts/phase11 and browser evidence under artifacts/phase0-convergence/tabletop-p8 are intentionally outside Git.

- node --conditions=react-server --import tsx scripts/atlas-v2-map-disposable.test.ts --fresh and scripts/guided-transaction-disposable.test.ts --pass-ten with the same prefix. Operator checks use --test ops/bootstrap.test.ts with that prefix.
- npm ci, npm run typecheck, npm run lint and npm run validate:unit in the owned checkout. Six focused format tests and 22 lifecycle and history tests. The initial broad run had three real lifecycle expectation failures and one history check with no Git context in the temporary copy. Added dependency and deletion coverage and supplied the real history. The repeat passed 3,412 tests across 460 files.
- Enable SERRIAN_TABLETOP_REBUILD_AUDIT, SERRIAN_TABLETOP_PASS_THREE, SERRIAN_TABLETOP_PASS_FOUR, SERRIAN_TABLETOP_PASS_SIX, SERRIAN_TABLETOP_PASS_SEVEN and SERRIAN_TABLETOP_PASS_EIGHT with value 1. Set SERRIAN_RESTORATION_PASS to each stage and run node --conditions=react-server --import tsx scripts/atlas-convergence-disposable.test.ts. MERCHANTOPT builds Next, generates route types and checks the complete 4,413-file production program. Set SERRIAN_RESTORATION_REUSE_PRODUCTION=1 only for identical production inputs after that build.
- Subsequent attempts exposed observer timing on combat commit, an assertion about the wrapper instead of the pinned plan, an unavailable protocol body and a duplicate test variable. The check now waits for the real combat record and captures the actual player preview response before rendering. Optimized build l3UlTCMfD1DDknw1-xZOe passed twelve groups including a real owner, signed-in player, unrelated owner refusal, revoked role, failed late insert, conflicting tabs, intentional replay and simultaneous requests. Screenshots include outline, phone, review, campaign, populated and long-title. Synthetic names and canary notes only. The final expanded MERCHANTOPT run passed 13 groups with 1920×1080, 1536×864, 1440×1000, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024 and 390×844. No horizontal page overflow was observed. The compact shell does require vertical scrolling. The last run's source SHA-256 was 3cc448acf3f543b88aa9e255df098aee6557bcb9d681b985a0d0279790ebc741.
- N passed 13 groups. Two players and a G.O.D. recovered after an isolated server replacement in 6,861 ms. A private roll, damage and the last unit sale were present before extraction. Only the selected Scene and shop description entered the new draft. Preparing that shop preserved the remaining stock of zero and balance of 107.
- IMPROVOPT passed 11 groups including mapless Quick Start over a dirty draft, reconnect, private check, combat, receipts and a second prepared Session. WALKOPT passed 13 groups including real PixiJS movement, equipment changes, independent observers, sharing and role loss. The 30-second eight-direction run recorded 16.8 ms p95 in this environment. The database catalog recorded 458 public tables. These are loopback browser checks, without owner acceptance or physical-device performance claims.
- Source cb6400fc integrates the application, deletion safeguards, browser journeys and same-schema fixture. Full typecheck covered all 3,338 roots. Full ESLint found a new test helper called use, interpreted as a React hook. Renamed it prepareCopy and verified the affected modules. Retain the independent warning about unused LoreFamily in scripts/worlds-stories-checks.ts. The final exact commit's hosted results and installed-command check belong to the handoff. A green local build cannot establish that an owner installation occurred.

[Manual playtest](phase-11-playtest.md). Next, have the owner try the same saved revision in two groups. The revised 11B assignment covers assisted exploration.

## Recovery qualification correction

The local full lint rerun passed with one pre-existing warning. Source 7f455c3f passed normal validation 53001934694. Recovery 53001934724 refused on the older populated 168 comparison, which still expected 47 added tables. Publisher 53001934708 refused. Keep that refusal. The corrected assertion checks all 50 names, including the three Adventure tables. The unchanged database inputs passed the local 168→197 upgrade, 409 preserved tables, paired PostgreSQL 18 dump/restore, exact populated gameplay comparison and independent restored upgrade via scripts/atlas-v2-upgrade-recovery-disposable.test.ts. No new SQL or application change. Requalify the corrected source.

The owner requested removal of generated screenshots and verified stopped disposable database clusters. The screenshot names above describe the review that took place. Use the [walkthrough](phase-11-playtest.md) and retained text results for future checks.

## Signed image and installed command

Follow [the owner walkthrough](phase-11-playtest.md). Main d9027706110dbc5899b57231a3cda1da56e36d11 passed [validation](https://github.com/Revty79/serrian-tide-website/actions/runs/53004088023), [environment recovery](https://github.com/Revty79/serrian-tide-website/actions/runs/53004087962), [all three Ubuntu jobs](https://github.com/Revty79/serrian-tide-website/actions/runs/53004088130/attempts/2) and [signed publication](https://github.com/Revty79/serrian-tide-website/actions/runs/53004087961/attempts/2). Keep the original Ubuntu artwork load timeout and publisher refusal. An unchanged full Ubuntu retry passed. No timeout or release gate was relaxed.

Independent selection on synchronized main returned this source first. The Linux amd64 manifest and configuration, source label and GitHub attestation matched sha256:0cd4c48a5600e63b46025db72529468551c0cc2a72e52f031750b13d9f6e253a. The [installed-command acceptance](https://github.com/Revty79/serrian-tide-website/actions/runs/53026497248) passed against the signed build on an owned Ubuntu runner. Migration 0196 is required for the private library. This verifies the release without installing it on the owner's server. No Phase 11B implementation or owner playtest. The later [rulings review](../../rules/owner-rulings-2026-12-31.md) keeps this source as a separate release.
