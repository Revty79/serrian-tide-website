# Dependencies and owner decisions

**Current direction** · [Live combat and environment](pass-08-09.md) · [Plan and evidence](battle.md) · [Release 7](living-world.md#qualified-release--december-29-2026) · [Rulings](../../rules/tabletop-continuation.md). Pass 7 qualified on 694f31a7. Under §25, 8 combines tactical play with automation and 9 covers perception and environment. Only the rebuilt Tabletop may run new combat. Keep all retired routes and historical actions closed. Stop before 10.

[Pass 1](README.md) · [Rulings](rulings.md) · [Network](multiplayer.md)

**December 29, 2026** · Follow [§20.6 as amended by §25](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md#206-current-implementation-passes) and the [current checklist](STATUS.md). The archived labels below belong to the 16-pass plan. Multiplayer is now 4, the isolated simulator is 5 and the conditional preview is 6A.

## Historical numbering and authorization

The following order belongs to the owner. Only 1 is authorized. Preserve earlier releases independently. Technical qualification, owner acceptance and authorization for the next pass remain separate.

| Pass | Deliverable and prerequisite to demonstrate |
|---|---|
| 1 | This inventory, rule reconciliation, baseline and architecture. Keep combat fenced and old history intact. |
| 2 | Convergence navigation and RPG workspace. Mount existing authorized reads/actions, role modes and mapless waiting flows. Keep working noncombat tasks reachable. |
| 3 | Preparation and adventure preparation. Version references and reusable groups, protect notes, validate permissions and preserve explicit activation before consuming maps. |
| 4 | Shared Atlas reader. Prove approved revision, licensed assets, ordinary historical windows, redaction, calibrated transforms, links and immutable source. |
| 5 | Equipped sprites, camera and independent travel. Require authoritative bounded intents, collision, transitions, visibility-safe projection and reconciliation from the first movement. |
| 6 | NPCs, shops, buildings and containers. Integrate exact physical access, visits, stock and persistent receipts with location transactions. |
| 7 | Multiplayer, chat, split parties and recovery. Qualify concurrency, control loss, scoped subscriptions, multiple maps, pause and restart for 2–12. |
| 8 | Isolated authoritative combat simulator. Resolve blocking rules and compare prior traces, costs, simultaneous outcomes, effects and recovery. Keep retired callers closed. |
| 9 | Tactical UI and play-by-play. Require simulator parity, audience-safe evidence, actionable pending decisions and complete intervention controls. |
| 10 | Independent automation modes and takeover. Require deterministic receipts, settings revisions, protected choice windows and corrections. |
| 11 | Visibility, environment, hazards and traps. Require agreed sight, timing, movement interruption and discovery rules. |
| 12 | Integrated traditional live play. Prove real multi-account scenarios, mapless continuity, resource budgets, history, recovery and owner review. |
| 13 | Preparation authors reusable Blueprint releases. Pin complete dependencies. Prove unrelated instances and later source changes stay isolated. |
| 14 | Dialogue, triggers, quests and branches. Validate reachability, safe repeat semantics, restart consistency and private consequences. |
| 15 | Solo and cooperative unattended play only for qualified definitions. Verify voting, choice ownership, missing decision handling and live takeover. |
| 16 | Publication and distribution readiness. Validate consent, dependency rights, revocation, version compatibility, packaging and independent qualification. No assumed commercial model. |

### Recommended sequencing refinements

Keep the sixteen passes. Bring identity, private projections, conflict handling and durable command keys into the first consuming pass. Define independent locations in 3–4 before the first board. A minimum authority and recovery path in 5–6 precedes multiplayer tuning in 7. Hidden-content filtering begins in 4 even though advanced sight rules wait for 11. Prepare the rule decision register before 8. Preserve a decision trail early so automation and unattended play never require a second engine.

### Pass 2 entry checklist

1. Obtain owner and independent review of this audit plus explicit authorization and scope for Pass 2. Recheck synchronized main, the latest published qualification and any intervening changes.
2. Reproduce the focused [baseline](verification.md) using owned fixtures. Preserve the recorded historical failures as separate concerns. Require the noncombat, authorization, roster, privacy, commerce, history and combat-denial checks on the replacement shell. No requirement to resurrect retired suites for UI work.
3. Carry forward the entry and waiting-state matrix, exact Character selection, mode-aware links, direct versus Campaign chat, private notes and closeout. Use the current panel services and projections. Agree which panels remain visible by default and how compact layouts open them. Keep access to all existing work.
4. Use synthetic desktop and narrow browser journeys with keyboard, Back/reload, stale selection, role loss and interrupted combat. Verify real save and return paths. No new map editor, combat execution, hosting dependency or database transition is implied by the workspace. Unknown combat rules do not prevent this bounded shell work.

### Open decisions by latest safe point

- **Before 2–3** — review the audit, approve workspace scope and priority of compact panels. Confirm whether Campaign consent requires pending invitations instead of direct addition. Decide presentation for existing unfinished combat without changing history.
- **Before 4–6** — agree which Campaign publication authorizes player-safe map use without source edit access, archive/revocation behavior, what happens if an approved historical pin becomes unavailable and how to reconcile explicit version changes. Confirm movement granularity, collision, diagonals, entrances, sharing of discoveries and controller policy.
- **Before 7–8** — local tavern combat versus global interruption, clock boundaries, reinforcement, exit and pursuit, merging/splitting encounters, out-of-scope effects, disconnect grace and pause/takeover. Confirm inactivity and carry by status, same-time conflicts, exceptional reactions, grapple escape, posture, dragging, resistant motion, forced displacement, armor ambiguities, spell and Ability gaps and hazard timing. [Detailed conflicts](combat.md).
- **Before 10–12** — select automation defaults and permitted override scopes, notification and correction policy, sight and trigger precedence and measured performance acceptance targets.
- **Before 13–16** — approve Blueprint author/publisher rights, permitted dependency reuse, ownership of saves, compatibility across releases, unattended coverage requirements, vote quorum/ties, abandonment and authorized referee takeover. No automatic permission for a later pass.

## Future Adventure Blueprint compatibility

Prepare would publish an immutable versioned definition with required rules version, dependencies, stable internal IDs, entry conditions, scoped visibility and supported modes. Resolve each World, appearance, NPC, shop, item and Encounter definition against permitted use. Keep G.O.D.-only material server-side. Never package an account's live records, Player secrets, purchase history or an existing Campaign save as a generic adventure.

Instantiate through the same Campaign continuity and Session owners. Record a stable mapping from definition IDs to this instance's people, locations, containers, objectives and events. Two launches must not share mutable stock, NPC injuries, advancement, reputation, relationships, explored areas, rewards or decisions. Pin versions until a reviewed upgrade. Maintain the original manifest for recovery.

A future authored trigger consumes a committed, in-scope event. Check predicates against authoritative state. Dialogue branches, quest objectives, authored behavior, encounter triggers, skill checks, relationships, reputation, discoveries and multiple endings submit ordinary validated commands. Use versioned trigger identity, occurrence and instance for repeat protection. Bound loops and recursion, make ordering explicit and validate unreachable branches. Persist decisions, pending choices, vote electorate and responses, rewards and resume cursor together with consequences. One save must survive restart while waiting for a vote or reaction without rerunning successful checks.

Traditional play can leave judgments to the authorized human. Solo and co-op require a coverage check for every reachable stopping point, decision owner, failure branch and required rule. Refuse unattended eligibility for unresolved manual steps. Do not infer permission to choose for absent Players. Pause for missing authority and preserve state. An authorized takeover claims a versioned controller, sees permitted context and pending work, and returns control only at an agreed safe boundary. No generative AI, alternative executor, payment or publication implementation is part of this pass.
