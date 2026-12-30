# Live combat and environmental play

[Current request and full acceptance list](pass-08-09.md) · [Status](STATUS.md) · [Controlling decisions](../../rules/tabletop-continuation.md) · [Original decisions and §25 crosswalk](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md) · [Role and automation matrix](rulings.md)

## Resume here

- [x] Pass 7 qualified and reported before entry. [Exact receipts and limits](living-world.md#qualified-release--december-29-2026). Synchronized main 694f31a75492fe9c042d954e3ae5304915d30d3c. Journal verified through 0195_campaign_creatures, 196 entries. No shared service or database operations. Keep every prior failure.
- [x] Preserve the owner brief, SHA-256 3cbaab3f265bd71fa987e03ad4880876d2f90316b14cb75a52ef7d0a06d67ceb. Supersede historical numbering and the stop at 7 solely for new authenticated Tabletop 8 and 9. Keep the [retirement audit](combat.md), historical write fences and outstanding old encounters. Stop before 10.
- [ ] 8A · Confirm sources, share pure mechanics and retain [independent simulator](simulator.md) coverage. Authenticate prepared and improvised starts, eligible arrivals and returns, signed balances, commitments, reactions, paralysis, competing completions, one clock and split-party reconciliation.
- [ ] 8B · Bind real [Atlas movement](mapped-play.md), actions, resources, effects, defenses and consequences. Test both privacy and affordability at commitment. Keep previews free.
- [ ] 8C · Per-function presets, personal standing orders, scoped control and overrides, deterministic visible choices, bounded progression, pause and attributed corrections.
- [ ] 8D · Guide pp. 5 and 8, compact accessible controls, inspector independent of pointer, G.O.D. preview, filtered expandable history, durable outcome receipt, end and reward review, post-encounter choices and recovery.
- [ ] Gate 8 · Record each of §8 cases 1–24 in authenticated browser sessions. Compare live and isolated traces. Preserve out-of-order and competing request evidence, restart and failures. Require a functional path before environment work.
- [ ] 9A · Current, explored and unknown geography, historical observations, map compatibility and scoped fog controls.
- [ ] 9B · Personal vision, obstruction, movable lights, sight checks independent of shared display.
- [ ] 9C · Detection, secret requests, authorized clues, retries and discovery history.
- [ ] 9D · Authored hazards, supported triggers, options and exactly-once persistent consequences.
- [ ] Gate 9 · §13 cases 1–22 through town, interior and passage with different viewers. Include direct asset and mapless checks. Then §14 steps 1–25 with four Players and G.O.D. and 2/5/12 local benchmarks. Retain timings, limitations, screenshots and walkthrough.
- [ ] Consolidated qualification · §15–17, scoped custom appearance and both presets, optimized and regression runs, migration and recovery evidence, exact hosted validation, Ubuntu, signed publisher, independent provenance and actual installed updater. Report §20 including any gaps. No shared deployment.

## Mechanics and dependencies

All rows are requirements until checked against live evidence. [Initiative](../../rules/initiative-runtime-contract.md), [completion](../../rules/combat-completion-contract.md), [arrival](../../rules/combat-arrivals-departures-2026-09-08.md) and [affordability corrections](../../../COMBAT-RESUME.md) govern with the later [owner decisions](continuation-05-06.md).

| Decisions | Existing authority to reuse | Live proof and unresolved examples |
| --- | --- | --- |
| 001–011, 020–021, 045 | Session, Scene, roster, selected Campaign Creatures, effective Forms and initiative-capacity-service | Accept only present selected identities, frozen occurrences and legitimate reinforcements. A simple NPC without Dexterity needs a recorded ruling. No catalog defaults. |
| 012–014, 019 | initiative-runtime, initiative-affordability, declaration groups, simulator continuation | No rolled entry. Higher actors repeat. Keep signed carry including debt. Pass and Hold differ. Full Steps include ongoing work. An unaffordable cast cannot start on a multi-round flag. Separate flow and boundary. |
| 010, 019 | Signed continuation and departure | No awards of time while absent or paralyzed. Recovery needs a common fraction, half up, once. Frozen work keeps costs, awareness and trajectory. Recheck the actual occupant. Released effects continue. Handle disposition after combat. |
| 007, 012, 019 | Session command receipt, multiplayer pause, Scene state, scoped updates | Preserve split party decisions and communication. Reconcile one narrative period once. Disconnect never grants control. Independent simultaneous completions survive. Only incompatible claims use higher percentile, defender on tie, otherwise explicit ruling. |
| 017–018, 022–031 | Approved Atlas revision, occupancy and collision, movementInjuryTiming, simulator path | Square footprint and swept corners, physical diagonal and ceiling per step. Charge the interrupted step only through that step, retain actual stop. Flee requires departure confirmation. |
| 032–037 | Natural action costs, injury, opposed percentile | Grapple and like-against-like escape cost modified base 2 even on failure. No invented drag, posture, confinement or knockback. |
| 012–016 | percentile-resolution, defense-intervention, roll-runtime | Protect tied choices. Busy actors cannot defend. Check awareness and crossing separately. Decline costs zero, Dodge one. Block or Parry pays full before rolling, successful stop nets one and extends attack. Preserve genuine exceptions for manual resolution. |
| Attacks and protection | Action source, weapon, natural, Creature, ordinary-damage, incoming-effects, injury and health | Exact held gear, range, skill, location, armor, interaction, natural and temporary protection once. Single-head, whole-body and limb thresholds differ. Ambiguous anatomy requires a ruling. |
| Ranged, firearm, items | Inventory custody, firearm readiness and portion arithmetic | Recheck exact ammunition, reload and item access. Keep fired portions spent on interruption. No inferred damage or free draw. |
| Spell, ability, specials | Learned sources, current Mana, derived abilities, range and effect plans | Freeze check and pay on valid start. No refund on failure. Distinguish sustained, delayed, per-success and fixed results. Prose alone cannot establish an effect. |
| 002, 012–016 | Session roles, behavior scope, Chronicle, Creature rewards | Same calculations in all modes. No automatic control on disconnect, no AI. Keep every correction and avoid duplicate XP, loot and rolls. |

## Visibility and environment

| Decisions | Dependencies | Test boundary |
| --- | --- | --- |
| 005, 027, 038, 041–042 | Publication pins, individual memory, visible windows and assets | Retain observed terrain across compatible edits. No live data under fog or on remembered markers. |
| 039–040 | Character and Creature senses, approved doors, light and darkness | A party report cannot grant targeting. Ask for range or intensity when absent. |
| 043–047 | Checks, discovery, sound and history | Keep secret checks private across notifications, reconnect and pop-outs. No retry oracle. A sound clue need not reveal its source. |
| 048–050 | Scene preparation, [Living World](living-world.md), costs, movement and time | Disarm, bypass and reset use actual skills and tools. An unconfigured gas cloud needs a ruling on cadence. Recheck pause, split time and replay. |

## Verification log and owner walkthrough

Evidence belongs under ignored artifacts/phase0-convergence/tabletop-p8 and later tabletop-p9. Record exact named runs here. Preserve [multiplayer](multiplayer.md), [workspace](workspace.md) and the [ten-page theme guide](../../design/tabletop/serrian-tide-tabletop-design-guide.pdf). Begin from Run Active with an involved subset and test the same decisions in a mapless Scene. Compare the G.O.D. preview to a separate Player account. Actual live walkthrough and benchmark results remain open.

### 8A · First mapped and mapless entry implementation

The new command uses Session authorization, current Campaign owner and Player membership, play revision, the Session write lock, request fingerprints and the existing receipt. A prepared encounter is a selection template. Activation makes a fresh occurrence in that Scene and leaves the template unchanged. Only selected participants join. A missing movement or Dexterity source requires a G.O.D. explanation and both facts. The normal allocation still uses getBaseInitiative and the existing movement calculation. Preserve current Player coordinates and the selected Campaign Creature snapshot. The active encounter uses the existing exploration lock. Trades, sheet equipment, transfer and source use cannot advance while the split group waits. The [live table](live-table.md) tools and old action refusals remain separate.

Use the relational Initiative, participant and pending-action records for time and costs. This maintains compatibility with the existing effective Form, health and equipment readers, action source snapshots, modifier timing, power use, duration and recovery services. No call to retired network exports. The Scene holds immutable event batches separately from the decision state and the active pointer. Only rebuilt encounters with this Session's marker accept the new commands. Clock authority never comes from an order. Preserve all prior receipt checks. Validate each selected source again at the start of paid work.

- The shared round-continuity and tactical-path functions keep the isolated simulator free of database, service or fixture dependencies in the opposite direction. The original 31 cases passed with exit zero. Six new state and four retirement cases passed, including both tie orders, banked balances over thirty Rounds, simultaneous completions, distinct absence, debt, paralysis, late entry, incomplete commitments and rejection of synthetic inputs. Focused compiler and initial lint passed.
- Initial mapless browser on disposable PG18 at 196 passed through the owned restart, then timed out on a hidden explanation field. The transition reused the previous open section. Separate keys now create a closed reconciliation step with a blank explanation. The rerun passed four groups with no uncaught browser failures. The server reported early stream closures around navigation and shutdown. Both runs used the initial Scene snapshot before changing to relational clock persistence. Neither qualifies the final path. Keep failures in ignored tabletop-p8, including battle-dev-a and BATTLE-*.
- Still open at this point are authenticated relational replay, complete responses, source-backed actions, map trajectories, competing completions, rewards, automation, controls and the Pass 8 browser gate. The first screenshots showed an alarming “Map unavailable” while playing intentionally without one. The combat version now explicitly names mapless play.

### 8A · Relational timing checkpoint

- battle-dev-c refused on the first clock write because the internal Form reconciler applied the unconditional sheet freeze. The transaction rolled back. Internal mechanical writes now require a new encounter marker and current token, authenticated parent and exact PostgreSQL transaction, backend, Scene, Campaign and active participant. Overlapping active combat refuses. Voluntary Form and ordinary noncombat guards remain closed. The resource-guard and join-actors checks used independent copies of the retained disposable PG18 fixture. Two Characters and two distinct Goblin occurrences entered. A ruled 12-point action spent eight, froze, kept the remaining four through the boundary, recovered half an allocation and abandoned without reimbursement.
- battle-dev-d submitted Pause against the previous Round after the database committed but before the browser displayed the new token. The server refused the stale form. The journey now waits for the actual Round 2 heading. battle-dev-e passed all five development browser groups with exit zero, including ordinary sheet and cross-transaction refusals, a real pair of separate Players, owner, an unauthorized read, private ties, reload, banked balances, pause, disposable restart, reconciliation and active exploration. The development server logged early stream closures on navigation and restart. The paused screenshot shows both balances at 44 and an explicit mapless workspace. These results are scoped to the tested snapshot.
- Subsequent changes revalidate NPC Creature membership on entry and prevent free ordinary opportunities blocking a committed action after combat ends. clock-b passed 42 checks including 31 independent simulator cases and a new two-action postcombat continuation. Rerun the browser on the integrated source. All unsuccessful runs remain private. No migration here.
- Open dependencies include live conflicting claims and trajectories, released effects, mapped authority and source actions, defense, automation and override, reward and visibility history, the full qualification journeys and combined publication. This checkpoint does not establish Pass 8 completion.
