# Traditional tabletop launch register

[Owner direction](revised-phase-11.md) · [Original 11A evidence](phase-11-register.md) · [Owner rulings](../../rules/owner-rulings-2026-12-31.md) · [Deferred work](post-launch-roadmap.md)

The new 11B–11D sequence supersedes earlier numbering. Work stays on the original main checkout. Use disposable PostgreSQL and isolated applications. Preserve existing content and assisted and improvised play. Do not change Claude’s checkout, run a shared migration, deploy, or start Phase 12.

## Ordered checkpoints

1. Integration review, dependency correction and preflight. Start 1016d757 after the private library and the rulings. Verify the real sign-in and recovery flow, existing publication and private extraction, separate Campaign playthroughs, mapless start, multiplayer and persistence.
2. Assisted exploration. Require legal step interruption, scoped authority on every gameplay path, private pending decisions, detection and individual knowledge, interaction modes, competing claims and reconnect evidence.
3. Traditional authoring. Extend the saved revision and Campaign guide. Keep rewards, narration, objectives and Scene order in human hands.
4. Validate simple and detailed adventures, independent safe previews, exact dependencies and rights. Produce the consolidated launch audit and stop.

## Integration review

The existing path is **Convergence → Prepare → Adventures → Create from Prep**. Choose a Session, review individual fields and select just the plans to reuse. Save the private draft. **Use in Campaign** prepares a separate planned Session after destination review. **Quick Start** works without any draft. Roles can be matched with existing NPCs. Players and live state never need to be imported.

The library in src/features/tabletop-adventure uses owner checks, immutable versions, reviewed selection and native Session planning. sources.ts selects only permitted descriptions, future plans, reusable setup and approved illustrations. It omits played notes, Character records, communications, outcomes, stock and private player assignments. Hand-written text and illustrations still need human review. install.ts resolves published Atlas versions, Scenes and optional routes, Encounters, Creature groups, roles, handouts and G.O.D. instructions. A chosen map must be available at the destination. The G.O.D. opens the map during play. The introduction preview and explicit handout release remain separate. Instance facts and native Session changes stay with the destination. Editing or archiving a draft leaves existing copies alone.

Keep a66c0f61 (0196_private_adventures), cb6400fc (library and preparation), d9027706 (upgrade verification), 08d6b44e (0197_game_rulings) and 1016d757 (owner corrections) together when assessing integration. Incorporate only reviewed behavior in another repository. Reconcile foreign keys, permission predicates, journals, history and existing rule corrections there before any transfer. Never copy a source ledger over the destination.

### Sign-in and recovery

Use Next 16.5.3, Better Auth 1.7.32 and Zod 4.6.7 with this lockfile. A clean install and full npm audit reported zero flagged packages at review time, including development tooling. The transitive esbuild pin applies only to the old core-utils dependency. Keep the npm install policy intact. The isolated application built without approving additional package install scripts.

The [Better Auth upgrade guide](https://better-auth.com/docs/guides/1-7-upgrade-guide) explains the changed account identity. Both the original password browser test and the tabletop test exposed a 500 on the required issuer column after the dependency bump alone. Password recovery here explicitly requires the local issuer. src/lib/auth.ts now defines it as a private, server-controlled account field and supplies it when creating a credential. Never ship only the dependency diff. Keep the old index, column, existing credential records, sessions and recovery behavior. No authentication migration. A future provider needs its own reviewed identity mapping. Check for duplicate provider and account pairs and unexpected issuer values before using this strategy elsewhere. Resolve exceptional rows individually without merging identities.

The initial combined build and type check exhausted the compiler heap. The separate optimized build and browser run used SERRIAN_BUILD_SEQUENTIAL_CHECKS=1 and SERRIAN_BUILD_CPUS=1 with npm run validate:password-recovery in a disposable checkout. Type generation and the strict split production compiler are separately required. The browser first reproduced the 500. After the fix it exited 0. Five credential forms stayed disabled without JavaScript. Username and email submitted by POST, both session lifetimes worked, and a newly registered account had the required issuer, provider and matching owner. Four roles could reach recovery. Wrong confirmation, concurrent code redemption, replacement, expiration, reset, old password, prior sessions and replay were checked. Cross-origin requests were refused and repeated guesses reached the rate limit. No browser errors. This did not test a live domain, proxy or external sign-in provider.

A read-only aggregate on local DEV reported no conflicting provider/account pairs, no records outside the local credential convention and 195 migration entries at observation time. The 198-entry source also requires 0195_campaign_creatures from that point. Check the exact target ledger and schema, paired backup, isolated restore, rehearsal and client fence before any operator-approved transition. Never infer Production status from DEV or run individual SQL files. The owner operates shared environments.

### 11A integration result

Integration passed on the original private library, including the security correction above. No second library, new Adventure storage or automatic progression. The implementation checkpoint follows 1016d757 on main. Run the [first adventure exercise](phase-11-playtest.md) in two test Campaigns and compare the second after changing the first. Check that Quick Start also works with an unsaved preparation draft. An actual human-led session and physical devices remain unverified.

- The strict split production compiler covered all 4,472 files. The regular compiler covered 3,350 original roots. 25 targeted Adventure, movement, multiplayer, hazard and interaction tests passed. Drizzle check passed with an inert URL after the first configuration check refused a missing URL.
- IMPROVOPT passed 11 groups and MERCHANTOPT passed 13 on the same optimized input a1a46db2219f5816ce9aa9bdc7b70f5107f32372b90ec24945037ab171361616. See the [original test instructions](phase-11-register.md). These cover invitations, assigned Characters, separate accounts, mapless Session and fight, private media, closeout and rewards, extraction, two independent destinations, failed authorization, stale tabs and atomic rollback. The narrow Quick Start and desktop Scene outline were also visually reviewed.
- Populated PostgreSQL 18 rehearsal 195 to 198 passed, including eligible Creature retention, paired restore, approval and writer refusals, rollback and safe lost-response retry. The image binding in that data test is synthetic. Hosted release checks remain separate.
- No open defect in the existing Blueprint path prevents assisted exploration. The older manual questions about Poison Resistance, recovery and fractional overload still apply. Keep campaign-specific roles and discretionary text under human review. No owner or Claude integration acceptance is implied.

REOPENOPT passed six groups after a disposable app restart. The first assertion expected all Chronicle rows to remain identical. The corrected observer verifies every original row plus the Session and Scene reopening and exactly one entry per Scene member. Two Character profiles, prior audiences, XP, awards and private annotations were unchanged. A new message reached the other player. The first N run refused changed test inputs during this observer correction, before browser assertions. Keep that refusal separate. The five-worker feature run passed 3,426 tests with no skips. The 196-to-198 rehearsal also passed. See the [20-step playtest audit](launch-playtest-audit.md).

## Owner stop at 11B

The owner superseded the autonomous continuation instruction. Stop after 11B, the push and Larry’s handoff. Do not start 11C, 11D or Phase 12. Further work belongs in the separately managed site. Nobody should infer a release, migration, deployment or cross-repository transfer from a source push.

### 11A review closeout

Start 1016d757, end eff3106788a39acc9ad43f18d4cd68c07c0dd329. The earlier rulings tip passed its local checks but the hosted Ubuntu Atlas test timed out waiting for the first map’s saved revision. The publisher refused that source. This remains a separate recorded failure. The subsequent dependency and review tip passed validation and environment recovery. Those results do not qualify later source.

### 11B · Assisted exploration

Start eff3106788a39acc9ad43f18d4cd68c07c0dd329. The [handoff to Larry](larry-11b-handoff.md) records the implementation commit, tests, compatibility, rulings, open issues and a playtest script. Use that handoff as the closing report. Preserve the older roadmap as historical direction only.

- [x] Keep assisted, manual and automatic control in existing Scene interactions. Extend personal search, shared warnings, visibility, area effects and the private event queue.
- [x] Use the existing Session lock, play revision, actor ownership, exact step, request receipt and Initiative ledger. Keep free movement free.
- [x] Store holds until adjudication. Distinguish warnings, pending effects and already-applied automatic stops. A new movement always has to be legal.
- [x] Reuse the current schema and preserve Campaign settings. Exercise restart, two Players, owner preview, pause overlap and a live private decision.
- [x] Preserve the old failed camera, stale Round, missing test weight, selector, incomplete isolated file set, changed build input and offline runs as distinct from later evidence. Keep generated images out of Git.
