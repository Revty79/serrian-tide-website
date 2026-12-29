# CODY — TABLETOP PASS 5 COMPLETION AND PASS 6 CONTINUATION

The owner has reviewed your overnight development report and resolved the five outstanding questions.

These are authoritative Serrian Tide mechanical and architectural decisions. Record them permanently in the appropriate repository documentation, master plan, rules references, decision records and progress checklist before continuing implementation.

Do not substitute conventional RPG mechanics for these decisions.

Resume from the verified release c43226ae, or the latest verified descendant if additional work has occurred.

Preserve all previously completed functionality, existing data, security boundaries, deployment protections and approved design requirements.

---

# 1. INITIATIVE, ACCUMULATION AND PARALYSIS

## Normal Initiative accumulation

Initiative accumulates continuously across Rounds.

- Unspent Initiative carries forward indefinitely.
- There is no accumulation cap.
- Holding does not forfeit Initiative.
- Defending does not forfeit remaining Initiative.
- Negative Initiative carries forward as debt.
- Each eligible character receives their normal calculated Initiative allocation at the beginning of the next Round.
- Round transitions and Initiative progression remain separate concepts.

Examples using a normal allocation of 12:

- Holding an entire Round with 12 remaining results in 24.
- Holding another entire Round results in 36.
- Spending 5 from 12 defending leaves 7, resulting in 19 next Round.
- Ending a Round at -2 results in 10 next Round.

Do not introduce automatic Initiative expiration or anti-hoarding mechanics.

Preserve the previously established departure and absence rules. Characters who have actually departed an encounter must not accumulate Initiative while absent.

## Paralysis and equivalent suspension effects

Paralysis freezes the affected character's Initiative at its current value.

- Positive balances are preserved.
- Negative balances are preserved.
- No Initiative accumulates while paralyzed.
- Unfinished actions are suspended.
- Initiative already spent remains spent.
- Remaining action costs remain outstanding.

Example:

A character becomes paralyzed at -2 Initiative and remains paralyzed for two complete Rounds.

Their balance remains -2 throughout that period.

## Recovery from paralysis

When paralysis ends partway through a Round, the character receives a proportional Initiative allocation based on the remaining portion of that Round.

Round the resulting allocation to the nearest whole Initiative point, with .5 rounding upward.

Example:

- Normal allocation: 12
- Frozen balance: -2
- Recovery halfway through the Round
- Proportional allocation: 6
- Available Initiative after recovery: 4

Use the established Round timing model. Do not invent an unrelated real-time countdown or use an individual character's Initiative balance as a substitute for Round progress.

Prevent duplicate allocations at Round boundaries and through repeated recovery events.

## Suspended actions

Paralysis suspends unfinished actions rather than automatically canceling them.

This applies to:

- Attacks
- Spellcasting
- Reloading
- Movement
- Skill actions
- Other committed actions

Example:

A spell requires 8 Initiative. The caster has spent 3 when paralyzed.

- The 3 remain spent.
- The remaining 5 are still required.
- Casting resumes upon recovery.

Multiple suspended actions, if the existing mechanics permit them, retain their original timing and sequence.

Do not introduce a new concurrent-action system simply to accommodate this edge case.

If combat ends before recovery or completion, the player may decide whether to continue or abandon the unfinished action once capable of doing so.

Previously spent Initiative is never refunded merely because an action was abandoned.

## Independent effects

Effects that have already been released and operate independently continue normally.

Example:

A spell has been charged and released but has a delayed discharge. Paralysis of the caster does not prevent its scheduled discharge.

Distinguish between:

- An unfinished action requiring continued character involvement.
- An already released effect operating independently.

## Resuming committed actions

A suspended physical action resumes according to its original commitment and trajectory.

Do not automatically:

- Retarget attacks.
- Redirect movement.
- Cancel actions because the original target moved.
- Refund previously spent Initiative.

Example:

A character is frozen halfway through swinging a heavy war hammer.

The intended target moves away.

Upon recovery, the original swing continues through the originally committed path.

If the path is empty, the attack can miss.

If another character occupies that path, including an ally, that character is subject to the attack using the appropriate normal attack and defense mechanics.

Resolve the action against current world circumstances while preserving its original physical commitment.

Do not grant automatic hits.

## Awareness during paralysis

Awareness depends on the effect causing the paralysis.

Some effects leave the character conscious and aware.

Others suspend awareness entirely.

An unaware character resumes their committed action without knowledge of intervening events.

A conscious character may attempt to abandon or interrupt their suspended action upon recovery only when physically possible, subject to G.O.D. adjudication.

Already spent Initiative remains spent.

Do not assume every paralysis effect has identical awareness properties.

Use existing effect definitions wherever possible and identify missing definitions without silently inventing them.

---

# 2. MOVEMENT AND GRAPPLING

## Diagonal movement

Retain the existing approved movement calculation and physical-distance model.

Continue respecting:

- Actual physical distance.
- Published map scale.
- Character movement statistics.
- Applicable injury modifiers.
- Occupancy and collision restrictions.
- Diagonal corner restrictions.

Do not introduce a new cumulative movement rounding model as part of this assignment.

## Interrupted movement

If a character is grappled or otherwise interrupted partway through an individual movement step, charge the full Initiative cost of that step.

Example:

A diagonal movement step costs 3 Initiative.

The character is grappled halfway through the step.

The character spends all 3 Initiative.

Do not charge subsequent unperformed movement steps.

Preserve the actual interruption position and established occupancy rules. Do not grant free completion of movement through an obstruction.

If the existing board representation cannot safely represent an interrupted position, document the specific limitation rather than introducing unapproved positioning mechanics.

## Escaping a grapple

A grappled character has two available escape methods:

1. An opposed Grappling skill roll.
2. An opposed Strength roll.

The escaping character chooses which method to attempt.

The selected method is opposed by the grappler's corresponding ability.

Escaping a grapple costs the same Initiative as initiating a grapple.

Use the existing authoritative grapple initiation cost and applicable modifiers.

Do not invent a separate escape cost.

Apply the established Serrian Tide opposed percentile resolution rules, including defender priority on matching results.

A failed escape attempt consumes the committed cost and leaves the grapple in place.

---

# 3. SPLIT-PARTY TIME AND COMBAT SYNCHRONIZATION

The Tabletop must support split parties without requiring simultaneous independent combat simulation.

Example:

- Group A is fighting in the harbor.
- Group B is searching a lighthouse.

When Group A enters combat, Group B's active exploration progression pauses.

The G.O.D. resolves the harbor combat first.

The G.O.D. may then resume the lighthouse scene, representing events occurring during the same narrative period.

The groups synchronize before reuniting or before events require a shared timeline.

This is a tabletop sequencing model.

Requirements:

- Preserve the paused group's location and state.
- Preserve pending interactions and decisions.
- Do not advance paused characters through combat Initiative.
- Do not grant accumulated combat Initiative to uninvolved characters.
- Do not execute duplicate elapsed-time effects when reconciling scenes.
- Preserve communication and permitted non-gameplay tools while paused.
- Clearly communicate paused status to affected Players.
- Allow the G.O.D. to manage focus and override sequencing when necessary.

Do not introduce multiple autonomous real-time simulation engines.

The G.O.D. remains the final authority over narrative synchronization.

---

# 4. SIMULTANEOUS CONFLICTING ACTIONS

When two actions complete at precisely the same Initiative point and their outcomes directly conflict, resolve the conflict through an opposed percentile roll.

The higher roll wins.

Matching rolls favor the defender.

Example:

One character attempts to steal an item while its current possessor attempts to retrieve or retain it at the same Initiative point.

Resolve possession through an opposed roll.

Requirements:

- Use the appropriate existing opposed check for the situation.
- Use Serrian Tide percentile dice exclusively.
- Do not use network arrival order.
- Do not use database transaction order as the gameplay ruling.
- Do not silently prioritize the G.O.D., NPC or Player.
- Preserve committed costs.
- Prevent duplicate item ownership and duplicate rewards.
- Record the final resolution in the appropriate history.

If neither participant has an identifiable defensive role, request G.O.D. adjudication until an additional tie ruling is established.

This ruling applies only to mutually incompatible outcomes.

Independent simultaneous actions still resolve normally.

Example:

Two combatants delivering successful fatal attacks against each other at the same Initiative point may both die.

Do not change confirmed simultaneous completion behavior.

---

# 5. ATLAS MAP OWNERSHIP, REVISIONS AND CAMPAIGN INTEGRATION

Atlas remains permanently located within Worlds.

Tabletop consumes authorized Campaign map versions and must not become a second Atlas editor.

## Campaign map independence

Once a map is adopted into a Campaign, that Campaign must retain access to its authorized version independently of later changes to the original source map.

The Campaign effectively possesses its own working version.

Use the existing Campaign World, baseline and revision architecture wherever possible.

Do not unnecessarily duplicate entire Worlds or map databases.

## External source updates

When the original map creator publishes a newer revision:

- Notify the authorized Campaign owner or G.O.D.
- Offer an optional refresh or update.
- Do not automatically replace the Campaign's current map.
- Do not invalidate the existing authorized Campaign revision solely because a newer revision exists.
- Allow the Campaign to continue using its current version.

Provide an appropriate opportunity to review changes before accepting an external update.

## Campaign-owned updates

When the authorized Campaign owner or G.O.D. edits their own Campaign version through Atlas and commits the appropriate published update, Tabletop should automatically reflect that update.

Do not require the G.O.D. to manually reimport their own map every time they make changes.

Unpublished drafts must never leak into active gameplay.

Protect existing gameplay state, including:

- Character and NPC positions.
- Encounters.
- Fog of war and exploration memory.
- Campaign-specific modifications.
- Doors and interactive objects.
- Shop and NPC associations.
- Scene references.
- Player permissions.
- Session-specific state.

If an update introduces incompatible geometry, removes occupied locations or otherwise makes existing gameplay state invalid, preserve the last safe version and present the G.O.D. with a resolution workflow.

Never silently delete, relocate or corrupt Campaign content.

## Resolve the three Pass 6A blockers

You are now authorized to implement the necessary corrections for:

1. Campaign, Session and Character-specific map authorization.
2. Safe access to authorized historical map revisions.
3. Session-specific artwork and asset authorization.

Players must receive only the map data and artwork they are permitted to access.

Hidden information must be protected at the server and delivery layers, including direct asset requests, cached responses and reconnections.

Do not solve these issues by granting Players general World editing access or unrestricted access to the original World.

Preserve existing ownership and legitimate revocation protections.

---

# 6. AUTHORIZED EXECUTION ORDER

Continue working autonomously in the following order.

## Phase A — Permanent decision reconciliation

- Review the existing master plan and decision records.
- Incorporate all five rulings above.
- Reconcile conflicting historical documentation.
- Preserve prior confirmed decisions unless explicitly superseded here.
- Update STATUS.md and the permanent implementation checklist.
- Record remaining genuine mechanical gaps separately.

## Phase B — Complete Pass 5

Implement the confirmed combat simulator mechanics.

Expand the isolated simulator and regression coverage to exercise all rulings above.

Verify:

- Unlimited Initiative accumulation.
- Normal defense carryover.
- Negative balances.
- Actual departure versus paralysis.
- Proportional recovery.
- Rounding.
- Interrupted and resumed actions.
- Independent delayed effects.
- Original attack trajectories.
- Unintended targets and friendly fire.
- Awareness-dependent adjudication.
- Grapple interruption and escape.
- Split-party sequencing.
- Opposed simultaneous conflicts.
- Independent simultaneous completions.
- Persistence, replay and duplicate-request protection.

Do not enable retired combat implementations.

Do not claim complete combat coverage where authoritative mechanics are still missing.

For any unrelated unresolved rule, isolate the affected behavior, document the precise question and continue independent authorized work.

## Phase C — Complete Pass 6A

Implement and verify the three Atlas integration corrections identified during the overnight audit.

Prove that authorized Campaign maps can be safely consumed by Tabletop without exposing hidden data or modifying the original World.

## Phase D — Continue through Pass 6B and remaining approved Pass 6 work

Proceed through the remaining Pass 6 implementation defined in the existing master plan and overnight roadmap, subject to its established dependency requirements.

The objective is to establish a functional mapped Tabletop experience using actual authorized Atlas data.

Preserve the approved visual direction:

- Simple top-down 2D presentation.
- Polished pixel-art map rendering.
- Lightweight browser performance.
- Existing website themes and shared components.
- Central map emphasis.
- Compact gameplay controls.
- Free roaming outside combat.
- Appropriate tactical behavior during combat when authorized.
- G.O.D. authority and improvisational flexibility.

Do not introduce unrelated future-pass functionality merely to make a demonstration appear complete.

Do not proceed into Pass 7 or later without further authorization.

---

# 7. CONTEXT AND PROGRESS MANAGEMENT

This is a multi-stage assignment.

Maintain a permanent repository-based progress record throughout execution.

At every major checkpoint, record:

- Completed work.
- Current implementation state.
- Files and services affected.
- Confirmed decisions.
- Test results.
- Outstanding issues.
- Remaining authorized tasks.
- Next execution step.

After any context compaction, interruption or restart, reread the permanent progress records and resume from the actual verified checkpoint.

Do not rely on conversational memory alone.

Do not repeatedly ask about decisions resolved in this prompt.

Do not stop between authorized phases simply to request permission to continue.

If a genuinely unresolved decision prevents one specific feature, isolate that dependency and continue all other safe and authorized work.

---

# 8. TESTING, DEPLOYMENT AND ACCEPTANCE

Maintain the existing repository testing and release requirements.

Preserve:

- Existing Campaigns and Worlds.
- Existing Characters and ownership.
- Existing Atlas maps and artwork.
- Existing Session and Chronicle records.
- Multiplayer synchronization.
- Session Chat and Campaign communication.
- Roll privacy.
- Existing authentication and permissions.
- Guided database migration protections.
- Backup, restoration and disaster recovery.
- Signed image publication and updater verification.

Any necessary database migration must be additive wherever possible and integrated into the reviewed serrian-update migration process.

Verify migration from the previously qualified 194-entry database where applicable.

Do not modify shared DEV or Production databases.

Do not deploy to shared DEV or Production.

Use disposable environments for destructive, migration and recovery testing.

Perform meaningful browser testing with independently authenticated G.O.D. and Player accounts.

Verify both published website presets and scoped custom theme behavior.

Capture actual screenshots and maintain a review gallery.

Preserve all mandatory release checks and complete the installed updater rehearsal against the final qualified signed image.

Push completed, verified work through the established repository workflow.

---

# 9. FINAL REPORT

When the authorized assignment is complete, provide:

1. Pass-by-pass completion status.
2. Exact implementation summary.
3. Commit hashes and final qualified release.
4. Database migrations and updater requirements.
5. Actual test counts and results.
6. Screenshots and review gallery locations.
7. Remaining mechanical decisions.
8. Known limitations or deviations.
9. Instructions for testing the new functionality.
10. An honest assessment of what the owner can currently playtest.

Clearly distinguish:

- Implemented functionality.
- Independently tested functionality.
- Simulator-only functionality.
- Live Tabletop functionality.
- Deferred functionality.

Do not mark incomplete gameplay systems as complete simply because their underlying services pass tests.

The overall objective remains a fully functional Serrian Tide virtual tabletop that supports both carefully prepared adventures and completely improvised sessions, with optional automation and complete G.O.D. control.

Begin by recording the five owner rulings and reconciling them against the repository. Then continue the authorized work.