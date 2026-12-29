# Pass 5 · Isolated Initiative and combat evidence

**Current direction** · [Owner continuation](continuation-05-06.md) · [Rulings](../../rules/tabletop-continuation.md) · [Progress](STATUS.md). The earlier questions and authorization limits below describe the baseline before the five decisions. Complete isolated 5 and mapped 6 only. Live combat remains closed.

[Status](STATUS.md) · [Requirements](overnight-04-05-06a.md#pass-5--isolated-combat-simulator-and-continuous-initiative) · [Rule audit](combat.md) · [Ruling inventory](rulings.md)

## December 29 continuation

The isolated command now passes 31 scenarios. The authoritative [rulings](../../rules/tabletop-continuation.md) control every earlier case below. No live caller. The service stores synthetic spec and command receipts, replays into a fresh state and refuses changed retries. The dependency walk still rejects database, network and live writer imports.

| Scenario | Evidence and boundary |
|---|---|
| Allocation | 100 successive held Rounds from 12 to 1,212. Hold stays available until explicit closure. Defense 12 → 7 → 19. Debt −2 → 10. Actual departure retains the original row and deferred costs. |
| Paralysis | Freeze preserves −2 over two boundaries. Half of 12 gives four after debt. Half of five rounds up to three. The simulator accepts the shared Round's remaining fraction as an explicit referee fact. Sections 41–44 provide no fixed total duration. Rewind, missing proportions, repeated awards and a second full grant at the same boundary are refused or deduplicated. |
| Work and awareness | Active commitments retain their original order, roll, previous three and remaining five of an eight-point spell, ammunition and Mana. Travel, skill, reload and firearm work retain progress. A released spell reaches its independently supplied discharge point. A fixed swing cell can be empty or intersect a friend, using the existing normal defense window. Missing awareness stops. A sourced unaware effect automatically resumes. A capable conscious actor can choose when the G.O.D. permits. After combat the decision is retained for continuation or abandonment. No world-space physics, automatic damage or effect catalog inference. |
| Grapple | A half-diagonal is retained at (0.5, 0.5) with three paid and no further charge. The square fixture cannot adjudicate fractional occupancy. Further travel stops pending placement. Both escape checks use matching authored facts, existing opposition and Grapple initiation timing. A matching failure retains restraint. An explicitly two-handed example with one disabled arm costs four. No assumed handedness. |
| Other Scenes | Uninvolved actors are outside the combat roster. The waiting client sees the pause without combat data or changes in revision. The G.O.D. can inspect, override, resume and reconcile once. Pending facts and location survive. Chat and sheets remain outside this isolated clock. |
| Direct conflict | Two authenticated actors submit sealed actions in either order. Both pay. At common completion the controlling higher percentile wins, with priority to an identified defender on equality. A tie without a defender stops for an explicit ruling. Checkpoint replay preserves one outcome per item. Instant retention does not create a second cost. The separate mutual defeat and award tests still apply. |

Unrelated authored effects, prone and forced motion, crit collisions, incomplete or ambiguous anatomy and actual continuous occupancy remain outside automatic resolution. No public combat, Character mutation or new schema in this checkpoint.

## Historical initial run

**Partial.** The isolated service executes a bounded set of confirmed mechanics. No public combat UI, live mutation, application session credentials, queue, voice, scheduled job, environment override or schema change. Material unresolved rules limit 6A to read-only analysis. The old execution paths stay retired.

## Replay

Run from the project root with installed dependencies. The first command needs no database. The second creates and tears down its own PostgreSQL 18 cluster on loopback.

```powershell
node --conditions=react-server --import tsx --test scripts/tabletop-simulator.test.ts
node --conditions=react-server --import tsx scripts/inventory-containment-disposable.test.ts --tabletop-custody
```

The first command prints the fixed trace and executes 18 cases. The synthetic server verifies separate passwords with Better Auth, issues process-local sessions and binds each decision to the actor, encounter, point and original request. Two signed-in controllers can lock choices against the same opportunity before either sees the other's decision. Arrival order cannot select the winner. Only the referee can inspect the private log. Player reads omit foreign choices, hidden actors, private results, governing thresholds, correction reasons and other participants' sheets. This is an offline in-process service test. It does not expose an HTTP endpoint.

The harness supplies trusted synthetic scenario definitions and fixed percentile evidence. Each accepted command swaps a validated copy and appends a receipt. Refused commands cannot spend, mutate or append. A complete serialization of the scenario and accepted inputs reconstructs the same state, including locked choices, interruption and reaction windows. Save files are privileged test inputs. They are never uploaded or accepted from Players. The reference clock uses a fixed epoch. Independently issued authentication sessions stay outside replay. No live database stores the log. The runtime import audit follows local module edges including barrel exports after TypeScript type erasure, with an allowlist for external dependencies. Route, database, network, filesystem and live writer imports are forbidden in that graph. The service has no connection pool.

## Source to exercise matrix

See [the executable cases](../../../scripts/tabletop-simulator.test.ts) and [the reducer](../../../src/features/tabletop-simulator/encounter.ts). The named rule modules below are in `src/features/tabletop-operations` unless qualified. Preserve all historical caller denials.

| Evidence and authority | Exercise | Result and limit |
| --- | --- | --- |
| [Initiative](../../rules/initiative-runtime-contract.md), `initiative-runtime` and `characters/character-rules` | Calculated capacity, repeat, descending events and independent Round | Dexterity 25 at movement 2 gives 12 with no die. Faster actor acts twice. A retained Hold stays distinct from Pass. Two tied completions remain completed before the next ordinary choice, including two confirmed fatal outcomes. A disputed tie stops. |
| [Affordability correction](../../../COMBAT-RESUME.md), `initiative-affordability` and `combat-injury-timing` | Bull and Ysra with 2 left | Reject 4 and 5 before a Roll, Mana or commitment, even through the old multi-round flag. A cost of 2 can finish. One functioning arm on a verified two-handed cost of 2 produces 4. Missing equipment blocks. |
| [Departure ruling](../../rules/combat-arrivals-departures-2026-09-08.md) versus generic reset | Original 12 → 24 → 36 witness, real departure, two boundaries, JSON restore and authorized return | Original helper still characterizes undifferentiated suspension. Simulator excludes departed rows, also preserves −2 with 1.5 deferred, and never grants a fresh return allocation. Fresh occurrence receives its own authored total once. Flee spends ordinary movement. Departure follows a separate recorded decision. Incoming targeting loss stops for a ruling. |
| Master plan 019 and 026, [square fixture](../../../src/features/tabletop-simulator/board.ts) | Pass, debt, unfinished work and exact movement | Existing signed arithmetic can be rehearsed with explicit, scoped referee facts. The fixture comparing −14 → −2 → 10 is arithmetic evidence only. Missing carry facts stop. No unattended inactivity policy. Two 0.75 steps cost 2. Two 1.25 steps cost 4. Two diagonals retain 6√2 ft on the three-foot grid. Footprint, both swept corners, bounds and a disabled leg are exercised. No map data or route finding. |
| `defense-intervention`, `percentile-resolution` and `roll-runtime` | Busy refusal, awareness, No Defense, Dodge, Block and missing critical ruling | Decline costs zero, leaves the ordinary choice intact and rolls nothing. A successful cost-3 Block nets 1 and adds 3 to a valid cost-4 attack. It crosses a separate boundary without restarting. Nonexistent and unauthorized windows refuse. 00 + 1 gives 01. 00 + 0 gives 100. Critical collision remains pending. |
| [Fixed fixture](../../../scripts/fixtures/combat-completion-fixture.ts), [completion contract](../../rules/combat-completion-contract.md), `ordinary-damage` and `incoming-effects/resolve-incoming-effect` | Attack, protection and anatomy | Extracted the existing pure ordinary arithmetic unchanged, with the original module re-exporting it. On 79 against 40 the ones digit selects 9. Test gross 12 falls to 7 after worn 3 and racial 2 there, stays 12 at an uncovered location, and stops on missing coverage facts. The full stack receives gross once. |
| [Head](../../rules/combat-head-health-clarification-2026-09-09.md), [limb](../../rules/combat-limb-and-body-health-clarification-2026-09-09.md) and [reward](../../rules/creature-defeat-rewards-2026-09-21.md) rules | Injury, head thresholds and occurrence XP | A supported single head is unconscious at zero and dead below zero. Ambiguous heads have no automatic result. Limb-only loss disables the limb. The split of a separate confirmed three-point defeat is 2 and 1 including the credited killer remainder, exactly once after replay. No award in the original Rowan trace. |
| [Sustained fire](../../rules/combat-sustained-fire-clarification-2026-09-08.md), `firearm-attack` and the Initiative portion scheduler | Declared cadence, interruption, abandonment, restart of service, loss of control | Two rounds per elapsed portion. Six across three portions with one Roll. Previously fired ammunition stays spent after interruption and departure. Reloading the saved decision and resending the same request leaves the count unchanged. Direct bullet damage 8 with protection 2 and 1 gives 5. Missing bullet value or insufficient authored timing cannot silently proceed. |
| `percentile-resolution`, fixed Arc Bolt and trusted source inputs | Spell commitment, broken sources, corrections | The confirmed failed Bolt costs 3 Mana exactly once. A missing cost, insufficient Mana, invalid Initiative or missing governing check cannot produce a Roll. Corrections 79 → 78 → 77 retain the original pair, evidence and audience. Reinterpretation never reapplies downstream damage, cost or XP. |
| [Synthetic service](../../../src/features/tabletop-simulator/service.ts) | Competing authenticated accounts, private replay, disconnect and withdrawal | Two orders produce identical state. Restore while sealed, mid-action and awaiting response. Wrong encounter, changed retry, stale decision, revoked control and cross-actor response refuse. No timeout promotion, hidden defender or rolled result sent to an unrelated actor. |

## Fixed trace

1. Rowan starts at 26. Longsword 90 against 40, cost 6, projects 20. The trace has explicit starting overrides.
2. At 22 the G.O.D. supplies Goblin 1's Block 20 against 50. The tied ordinary choices lock. Mira uses Bolt 12 against 40, leaving 17 Mana. Goblin 2 attacks with 55 against 50. Goblin 3's supplied travel is 4, 2, 2 ft. These are the historical fixture's continuous segments, separate from square movement.
3. At 20, gross 6 plus five additional successes agrees with the supplied ruling of 11 to the three-HP head. Severing is a supplied fact. The simulation invents no missing Goblin protection or general severing threshold. The hit is fatal and grants nothing. Rowan's 74 against 40 Dodge spends one, leaving 19.
4. Rowan's 09 against 40 swing projects 13. At 18 Goblin 2's 78 against 50 Block of that miss costs the full 4, leaving 14. Its next cost-4 attack would land at 10, crossing 13. That projection spends nothing.
5. At 18 Bolt has no damage. Goblin 3's next declaration remains sealed pending Mira's ordinary choice. The original ends without a defense, fee or invented awareness. Only the separate explicit Hold variation checks eligibility and the supplied 36. No new attack Roll or unseen outcome is manufactured.

## Custody refusal and positive control

The original [Pass 1 run](verification.md#historical-inventory-run) stays failed. The named filter executes a separate parent and two new child cases, using the original database fixtures. It does not reclassify or skip any failure in that historical run. Both the zero-cost combat retrieval and concurrent theft of the root return **Combat — Coming Soon** against the active fixture. Inventory, instances, equipment, version and audit remain unchanged. Outside combat, competing authorized theft and loss commands on the same version produce one success, one changed-version refusal and one audit after retry. In isolation the original inventory graph demonstrates the stolen ancestor blocking the child versus a detached, usable copy. Disputed simultaneous priority requires adjudication.

## Historical questions answered in the continuation, plus residual source gaps

- **019 and inactivity.** If Mira spends an entire Round holding, passes after a defense, or is paralyzed with negative Initiative, what qualifies for the reset, and how should outstanding costs and negative balances carry? No automatic cap or unlimited passive accumulation was enabled.
- **037 and movement.** If Rowan is grappled on the first diagonal, which escape check, cost, resistance and timing govern the next step? Confirm partial step expenditure when interrupted, posture and forced movement before claiming those paths.
- **Separate clocks.** When a fight starts in the harbor while a second group searches the lighthouse, which events share a Round, and how are they reconciled on entry?
- **Contested outcomes.** If theft and instantaneous retrieval finish at the same point, who adjudicates possession? Confirm priority for disputed simultaneous effects and changed targets. Confirmed same-point completions survive.
- **Source gaps.** Blank or prose-only effects, exceptional anatomy, protection conflicts, disputed progress on rituals, hazards without a timebase and unconfirmed spell or ability behavior stay pending. This is a bounded source-backed simulator. It does not link every Character, Creature or catalog definition, calculate every consequence, automatically adjudicate status durations or run live combat.

## Local checkpoint

The 18 simulator scenarios and three custody TAP cases passed. The first dependency audit missed an index module and failed. The corrected audit follows it. The inventory runner's historical unfiltered result stays in [the original record](verification.md). The broader checks passed 1,035 focused cases including 180 retired bodies across six role/authentication states, 3,362 unit tests, all 3,194 TypeScript roots and affected-file lint. The additional optimized browser regression after sharing the existing damage function passed 36 groups with unchanged historical records. Final isolated simulator refinements required no web integration. See [the status file](STATUS.md) for exact scope and verification. No migration in Pass 5.
