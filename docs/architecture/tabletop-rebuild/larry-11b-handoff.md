# Larry’s handoff · Serrian Tide through 11B

The owner requested a stop at 11B. The owner plans to continue in Larry’s repository. This report covers the original site only. Neither Larry’s checkout nor shared databases were changed.

## Source for comparison

Compare against `d3e779e483832d7f84240171256e6c8e53ad8468`. The final application commit is [2794216678d4daff37d87c15eebf123a2b4ed943](https://github.com/Revty79/serrian-tide-website/commit/2794216678d4daff37d87c15eebf123a2b4ed943). The closing commit adds this handoff, the register entry and a test of Campaign defaults across Sessions. To identify the handoff commit on main, run `git log -1 --format=%H -- docs/architecture/tabletop-rebuild/larry-11b-handoff.md`.

| Source | What to carry forward |
| --- | --- |
| fc7f866b, eff31067 | Use the final lockfile with Next.js 16.5.3, Better Auth 1.7.32 and Zod 4.6.7. Keep the credential issuer hook in src/lib/auth.ts. A version bump alone produced a 500 on account creation against this site’s required issuer column. Inspect your own account model and provider keys before adapting that hook. |
| a66c0f61, cb6400fc, 7f455c3f, d9027706 | Private Adventure library, immutable revisions, reviewed extraction from Prepare, independent Session copies and restore checks for all three tables. Start in src/features/tabletop-adventure. Preserve ordinary Quick Start, manual role matching and private material boundaries. |
| 08d6b44e, 1016d757 | Fate policy, physical armor layers, lifecycle checks and the owner’s rulings across combat, sheets, progression and inventory. Port the service changes with their projections, guards and tests. |
| 11B after eff31067 | One existing map and Initiative pipeline. Assisted is the default for consequential actions. G.O.D.s can choose Manual or Automatic, change the Campaign default and override individual objects or entry areas. Deliberate search, personal knowledge, private warnings and independent pause controls use the existing play workspace. |

## How to trace a stop

1. Start with `tabletop-map/binding.ts` and `tabletop-battle/path-service.ts` under src/features. Validate each legal step before changing location. The client’s intended destination is a suggestion for a fresh route. It grants no authority to teleport or spend future steps.
2. `tabletop-environment/adjudication.ts` asks for a private Perception check, with Wisdom where applicable. Passive checks start off. A warning holds the Character **before** the square. A miss grants no knowledge. The warning does not disarm the source. The G.O.D. chooses what to disclose.
3. `tabletop-environment/danger.ts` handles entry. Assisted stops on the entered square before an effect. An automatic stop records an already applied effect. Releasing it cannot repeat damage. Manual leaves consequences to the G.O.D. A private invalidation prompts the owner to re-read. Only the owner’s interaction projection contains the queue, instructions and private source.
4. `tabletop-multiplayer/state.ts` reads active membership and durable holds before writes, including through ordinary sheet services. Separate table, Scene and Character pauses compose. Releasing one does not cancel the others. Keep the Session lock, command receipts, optimistic revisions, step increments and authorization on every retry. Conversation and inspection remain available.
5. Use the map’s **Movement on hold** alert to resolve, request a check, invite a reaction, reveal to the involved Character, cancel or release. A continuation is a choice. Starting an encounter and deciding the story remain explicit G.O.D. actions.

## Database and compatibility

The requested baseline has 196 journal entries. Two additive migrations bring this source to 198. No change to earlier SQL and no new 11B migration. Check the destination’s ledger and schema independently. A previous read-only sample of this site’s DEV was at 195, which also needs 0195_campaign_creatures. Production status is unknown.

| Migration | Table | Purpose |
| --- | --- | --- |
| 0196_private_adventures | tabletop_adventure | Owner, archive flag, title and current revision |
| 0196_private_adventures | tabletop_adventure_revision | Private versioned blueprint documents |
| 0196_private_adventures | tabletop_adventure_instance | Campaign and Session copy, source revision, request, manifest and progress |
| 0197_game_rulings | campaign_fate_policy | Campaign choice for awarding Fate |
| 0197_game_rulings | character_fate_roll | Persisted d10, policy and award, once per Character |
| 0197_game_rulings | item_armor_layer | Mechanical equipment layer independent of art |

11B extends existing JSON in `tabletop_map_state` (interaction settings, private pending events, continuation, discovery and hazard state) and the pause decisions in `tabletop_live_decision`. Keep the existing called-check, roll, inventory, receipt and history stores. Earlier rows can omit the new fields. Older binaries do not enforce the new holds. Resolve pending decisions before switching implementations. Rehearse schema and data transfer in isolation. No direct SQL replay, implicit conversion of permissions, identity remapping or deployment is authorized by this report.

## Rules and owner decisions

Read the [numbered rulings and implementation map](../../rules/owner-rulings-2026-12-31.md) with the code. It records all 50 and the still-open questions.

- 1–12 cover vital locations, distinct Health pools, healing, waking and paralysis. 13–21 cover holds, hands, charged steps, cancellation and combat advancement. A forced interruption charges the started step. Voluntary cancellation keeps only the amount already spent. Free exploration costs no Initiative.
- 22–32 cover casting, Special Abilities, poison, recovery and racial caps. 33 applies traps to affected Characters, NPCs and Creatures once per participant. 34–39 cover load, armor layers, change and Fate. 40–50 cover area effects, roll audiences, range, Mana, Quintessence, modifiers, projectile limits, hit location and order of defenses.
- Treat authored trap damage as the G.O.D.’s final amount after defenses. Never apply defenses twice. No new search bonus, range, movement tax or Initiative formula. Missing Poison Resistance text, recovery rolls, partial overload increments, unusual anatomy and unknown weights still need human review.

## Playtest in an isolated Campaign

Start mapless with Quick Start first. Then open an approved map, assign two players, place a concealed pressure plate between one Character and a chest and leave Assisted selected. Click beyond it, try again, refresh and compare the G.O.D., player and other player views. Pause that Character, the Scene and the Session. Release one scope at a time. Resolve the plate, choose a fresh route and approve opening the chest. Try Automatic with **Stop movement on entry** enabled and confirm one effect. Enable **Check for danger before entry** on a fresh concealed square. On a successful check, verify the Character remains outside the area until a ruling. Never use real player data for a port rehearsal.

## Verification and outstanding issues

All browser fixtures used independent local PostgreSQL and application processes. “Production build” in fixture logs means an optimized isolated build. No live user acceptance is implied.

- Earlier checkpoints passed a clean sign-up, credential sign-in and password recovery exercise, the 3,426-test feature run, split application compilation, and populated 195 and 196 to 198 migration rehearsals with paired recovery, rollback and refusal checks. The Adventure library tests used two independent Campaigns, existing Prep and private source exclusions. See [the integration register](revised-phase-11-register.md) and [the original Adventure register](phase-11-register.md).
- During 11B the two-player N exercise passed all 13 groups. It covers restart with pending rolls, delayed actions across a pause, private responses, offline draft retention, role loss, Scene transfers and the last-item purchase race. The first disconnect run reached the browser’s offline page. Live connection status now commits with the initial synchronized render and the retest passed.
- Separate optimized runs passed two discovery groups, three armor groups, three healing and paralysis groups and four contested movement groups. G.O.D. private WIS checks and restricted reveals worked. A unique charged item changed owners exactly once. An earlier movement test failed while chasing an animated camera. The corrected run observed 30 seconds of eight-direction motion, zoom, two observers and equipment replacement.
- All four owner checks passed in the optimized ASSISTOPT exercise. The first click aimed past a concealed plate. It stopped at (15, 12). Three further clicks, a keyboard move and direct submissions could neither pass the plate nor open the chest. The G.O.D. received a private alert. Tests checked both player responses and the owner’s player preview. A process restart preserved all three pause scopes and the event. The owner released it through the visible controls. Stale clicks failed. A separate real, successful, private percentile roll held the runner one square **before** the trigger. That hold survived refresh and an attempted move. A genuinely missed search and an empty square returned the same message.
- ASSISTOPT passed seven groups. TRAPOPT passed three more on the same production input digest `1b4c92b021828e4b33822a291886a8d275acd72fc9f788a4b26c9f2f08f2cf08`. Tests covered manual and automatic control, durable automatic stops, double submission, attempted reapplication, one hit per applicable body part, disarm, two simultaneous arrivals and one multi-square NPC. The digest identifies a local test input set before a later town test adjustment. Signed image eligibility is separate.
- WALKOPT passed 13 groups on repeat including selected sheet sharing, withdrawal, role revocation and lost media access. An earlier run timed out observing receipt of the shared sheet. TACTICOPT passed five groups covering movement, occupancy and grappling. QUESTOPT passed four covering discovery, a G.O.D.-started encounter, combat, reconnect and reconciliation.
- All 494 tabletop tests passed with zero skips. The optimized application type check covered 4,473 files. Focused checks covered all 43 changed TypeScript files. Earlier test copies missed documentation inputs. A stale optimized build correctly refused reuse after the adjudication changes. The owner checks above used a fresh build.
- The DOOR run passed 13 groups on repeat. The earlier observer assumed movement was legal during a pending search. The corrected exercise proved the server holds movement until a ruling, permits a new step after release and rejects stale approval. Two earlier attempts used the old expectation.
- The town test originally assumed Automatic at entry and again on a fresh mapless Session. The corrected exercise explicitly selects that preference for the test Campaign. New Campaigns start in Assisted unless an existing choice overrides it.
- TOWNOPT passed all 17 groups on the final test inputs. Four separate players explored a town, requested searches, opened a chest by approval, contended for the last shop item and reconnected across a pending decision. Restart preserved locations, private audiences, stock and balances. The new mapless Session inherited the selected Campaign default. Conversation, trade and access revocation passed.
- Lint passed for the changed files. Changes to town test setup were checked separately. Use the numbered tests in [the owner exercise](launch-playtest-audit.md) to continue with human players. The optimized tests used synthetic accounts. They do not establish physical device acceptance, a real Campaign transfer or full release qualification.

## After playtesting

- **P0** No confirmed security or data-loss defect in the four stop-and-release cases. If a private trigger appears in another player’s response or if a retry repeats damage, stop the session and preserve the request IDs.
- **P1** Check a real group and a real disconnect before accepting the port. Verify secret data boundaries on Larry’s implementation separately. The owner requested a stop at the Git push. Treat image publication, signed updater compatibility and live migration approval as unverified for this final source.
- **P2** Review warning wording, multi-location navigation and mobile touch use with players. Test unusual equipment and anatomy against real records. Resolve the open rule questions above with the owner.
- **P3** Keep additional event-specific editors, multi-window refinements and any richer reaction workflow for later owner review. Boundaries and puzzle areas can prompt the facilitator. They do not start fights, solve puzzles or move the story automatically. Reactions use chat or an existing check. Search ahead is explicit. There is no unapproved cautious-movement speed rule.

No work on 11C, 11D, Phase 12 or Larry’s site. Preserve any pending holds and current copies across a cutover. Check the player-safe API and database state as well as what is visible on screen.
