# CODY — SERRIAN TIDE TABLETOP REBUILD
# PASS 10 — COMPLETE TRADITIONAL TABLETOP QUALIFICATION, CORRECTION AND FINALIZATION

Repository: Revty79/serrian-tide-website

## 1. EXECUTION AUTHORIZATION

Complete any currently active, owner-authorized assignment and its required verification before beginning this assignment.

Do not interrupt or duplicate ongoing release testing.

Once the existing assignment is complete, proceed autonomously through the entirety of Pass 10.

This assignment authorizes:

- Comprehensive Tabletop auditing.
- Completion of missing previously approved functionality.
- Correction of implementation defects.
- Mechanical verification and correction.
- Interface and usability improvements.
- Performance improvements.
- Multiplayer qualification.
- Complete traditional adventure testing.
- Permanent technical documentation.
- Future rebuild reference documentation.

Stop before Pass 11.

Do not deploy to shared DEV or Production.

Do not begin a website rebuild.

Do not begin Store implementation.

---

# 2. PRIMARY OBJECTIVE

Complete the traditional Serrian Tide virtual tabletop to the point that the owner can create a Campaign, invite real Players and conduct an entire traditional tabletop adventure through ordinary website controls.

The experience must support:

- Completely improvised adventures.
- Extensively prepared adventures.
- Mapless gameplay.
- Mapped gameplay.
- Independent Player exploration.
- Split parties.
- NPC interaction.
- Merchants and commerce.
- Combat.
- Environmental gameplay.
- Manual G.O.D. control.
- Assisted gameplay.
- Supported automatic resolution.
- Persistent Campaign progression.
- Session closure and continuation.

The Tabletop must remain usable by ordinary Players and G.O.D.s without requiring development tools, database access, custom scripts or administrative intervention.

This is a comprehensive completion and correction assignment.

Finding a previously requested feature missing is authorization to complete it within the traditional Tabletop scope.

Do not merely produce an audit listing problems that can reasonably be corrected during this assignment.

---

# 3. OWNER'S LONG-TERM ARCHITECTURAL DIRECTION

The owner intends to complete, operate and playtest the entire existing website, including the future Store, before considering a clean architectural rebuild.

This does not reduce the implementation standards for the existing website.

The current application must become a fully functional reference implementation.

Its proven mechanics, calculations, services, workflows, database relationships and approved visual components should be reusable or reproducible during a future rebuild.

During Pass 10:

- Preserve proven authoritative calculations.
- Avoid embedding gameplay mechanics directly inside visual components.
- Avoid duplicating server-side calculations in browser components.
- Keep presentation and mechanical responsibilities distinguishable.
- Keep database access behind appropriate existing services.
- Document strong coupling and architectural problems.
- Correct unnecessary duplication where safely within scope.
- Avoid unrelated architectural rewrites.

Do not rewrite functioning systems solely for hypothetical future requirements.

The objective is a working application with a trustworthy reference for future development.

---

# 4. AUTHORITATIVE SOURCE REVIEW

Before substantive implementation, review the current repository and reconcile all applicable requirements.

At minimum review:

- Repository AGENTS.md and applicable development instructions.
- Tabletop master plan.
- Master plan Sections 1 through 26.
- All 50 original approved decisions.
- Current pass numbering and crosswalk.
- Section 10 essential demonstration journeys.
- Section 18 additional acceptance journeys.
- Section 19 gameplay and automation decisions.
- Section 20 preparation and gameplay requirements.
- Section 24 website appearance requirements.
- Sections 25 and 26 revised implementation order and owner corrections.
- Tabletop rebuild STATUS.md.
- Current implementation roadmap.
- Tabletop design guide.
- Preparation and workspace reports.
- Multiplayer implementation reports.
- Combat audit and mechanical coverage.
- Combat simulator evidence.
- Owner continuation rulings.
- Atlas and Campaign map authorization.
- Pass 7 Living World implementation.
- Pass 8 and 9 battle and environment evidence.
- Existing Character, Creature, inventory, equipment, spell, skill and ability systems.
- Current website appearance and navigation implementation.
- Latest owner-authorized changes made after Pass 9.

Known historical qualification baseline:

- Pass 7 qualified at 694f31a7.
- Passes 8 and 9 qualified at 48f6fe33.
- Database ledger remained at 196 through Pass 9.

Verify the actual current HEAD and database requirements before relying on these historical references.

Preserve legitimate subsequent changes.

The most recent explicit owner decisions supersede conflicting historical proposals.

Do not reopen settled mechanical decisions without concrete evidence of a contradiction.

Do not invent missing Serrian Tide rules.

---

# 5. PERMANENT EXECUTION TRACKING

Create a permanent Pass 10 assignment and implementation register in the existing Tabletop rebuild documentation.

Break the assignment into:

10A — Complete functionality and dependency audit.
10B — Interface and gameplay completion.
10C — Mechanical verification and correction.
10D — Integrated traditional adventure testing.
10E — Performance, security and reliability.
10F — Permanent rebuild reference.
10G — Final qualification and owner handoff.

Maintain a checklist for each phase containing:

- Requirement.
- Source of requirement.
- Current implementation.
- Relevant files and services.
- Current completion status.
- Defects identified.
- Required correction.
- Actual verification.
- Remaining limitation.
- Next action.

Use clearly distinguishable classifications:

- Verified complete.
- Implemented but unverified.
- Partially implemented.
- Missing.
- Defective.
- Intentionally manual.
- Blocked by missing authoritative mechanics.
- Reserved for a later authorized pass.

Maintain permanent progress checkpoints throughout development.

After context compaction, interruption or restart, reread the assignment and latest checklist before resuming.

Do not rely solely on conversational memory.

Do not restart completed work.

---

# 6. PASS 10A — COMPLETE FUNCTIONALITY AND DEPENDENCY AUDIT

Review the entire current Tabletop experience through the actual website.

Compare the implemented application against every applicable approved requirement.

Inspect both backend implementation and ordinary user accessibility.

A functioning service without an accessible gameplay workflow does not constitute a completed feature.

Identify:

- Missing buttons and actions.
- Controls without functioning behavior.
- Placeholder interfaces.
- Inaccessible backend capabilities.
- Incomplete workflows.
- Incorrect permissions.
- Inconsistent calculations.
- Missing server validation.
- Incomplete persistence.
- Duplicate implementations.
- Broken navigation.
- Hidden developer dependencies.
- Unnecessary confirmation sequences.
- Excessive scrolling.
- Information presented in the wrong place.
- Unexplained terminology.
- Missing visual feedback.
- Unhandled loading, failure and recovery states.
- Features requiring knowledge of internal identifiers.
- Features requiring manual database changes.
- Existing features lost during previous rebuild work.

Inspect dependencies between:

- Accounts.
- Characters.
- Creatures.
- Campaigns.
- Worlds.
- Atlas.
- Preparation.
- Sessions.
- Scenes.
- Encounters.
- Inventory.
- Equipment.
- Merchants.
- Communication.
- Initiative.
- Combat.
- Conditions.
- Environment.
- Chronicle.
- Experience and rewards.

Correct defects associated with approved traditional gameplay.

Record unrelated website concerns separately.

Do not expand this assignment into unrelated website redevelopment.

---

# 7. PASS 10B — COMPLETE GAMEPLAY EXPERIENCE

## 7.1 Campaign and Session preparation

Verify the complete ordinary user workflow for:

- Creating a Campaign.
- Selecting or associating a World.
- Selecting authorized Atlas maps.
- Managing Campaign-specific content.
- Inviting Players.
- Accepting invitations.
- Selecting Characters.
- Preparing Scenes.
- Preparing Encounters.
- Adding Creatures.
- Adding NPCs.
- Preparing merchants.
- Preparing traps and hazards.
- Preparing handouts.
- Recording private notes.
- Establishing opening locations.
- Choosing participants.
- Starting a Session.
- Resuming an existing Session.

Pay particular attention to adding existing Creatures to a Session or Encounter.

The owner has previously identified confusion in this workflow.

A G.O.D. should be able to find an existing Creature, select it, add the required quantity and place or prepare its Campaign occurrences without unnecessary navigation or recreation.

Preserve source definitions and Campaign-specific occurrence identity.

Make the available next action clear.

## 7.2 Improvised gameplay and Quick Start

Prove that extensive preparation is optional.

A G.O.D. must be able to:

- Open a Campaign.
- Choose an available map or start mapless.
- Invite or admit eligible Players.
- Start playing.
- Introduce NPCs.
- Introduce Creatures.
- Add treasure.
- Create a temporary merchant.
- Introduce encounters.
- Share information.
- Request checks.
- Create environmental interactions.
- Record notes.

All without abandoning active gameplay.

Allow improvised material to be retained appropriately for later use.

Do not require complete NPC biographies, completed adventure structures or prepared dialogue trees.

Verify canceling Quick Start preserves existing drafts and notes.

## 7.3 G.O.D. active gameplay interface

Review and complete access to:

- Active Session controls.
- Current Scene.
- Participant list.
- Individual Character locations.
- Split-party controls.
- Selected actor inspector.
- Quick Add.
- Quick placement.
- Creature and NPC controls.
- Player perspective preview.
- Automation controls.
- Interaction approval.
- Pause and resume.
- Encounter initiation.
- Initiative controls.
- Round controls.
- Pending decisions.
- Combat history.
- Environmental controls.
- Lighting and visibility.
- Handouts.
- Private notes.
- Communication.
- Dice.
- Rewards and experience.
- Session closure.

The G.O.D. must be able to perform normal gameplay activities without repeatedly returning to the Preparation interface.

Keep advanced or uncommon tools available without overwhelming the central gameplay surface.

Selecting or inspecting a participant must never advance gameplay.

## 7.4 Player gameplay interface

Verify the Player has convenient access to:

- Their selected Character.
- Current location.
- Map and movement.
- Nearby interactions.
- Character sheet.
- Health and injuries.
- Mana and applicable resources.
- Current Initiative.
- Equipment.
- Inventory.
- Skills.
- Spells.
- Abilities.
- Frequently Used Skills.
- Favorite actions.
- Dice.
- Pending checks.
- Defensive decisions.
- Combat history.
- Session Chat.
- Private communication.
- Personal notes.
- Authorized handouts.
- Applicable status effects.

The Player must be able to complete ordinary activities without requiring the G.O.D. to operate the interface on their behalf.

Do not present G.O.D.-only controls to unauthorized Players.

## 7.5 Favorites and frequently used actions

Complete the previously approved optional favorites functionality.

Support quick access to eligible:

- Skills.
- Spells.
- Abilities.
- Equipment.
- Common actions.
- Percentile checks.

Reconcile the actual Character sheet implementation.

Reuse existing Frequently Used Skills data where available.

If the previously expected Character feature is absent, establish a single appropriate shared Character-level source rather than maintaining conflicting duplicate lists.

Keep workspace tool favorites distinguishable from Character-specific action favorites.

Allow Players to manage favorites without altering Character ownership or mechanical eligibility.

Favorites are shortcuts and must always respect current authoritative Character state.

## 7.6 Workspace and synchronized windows

Complete and verify the existing workspace requirements.

Support applicable:

- Movable panels.
- Docking.
- Resizing.
- Saved layouts.
- Reset layout.
- Collapsible tools.
- Customizable shortcuts.
- Secondary windows.
- Authorized synchronized pop-outs.
- Fullscreen gameplay.
- Multi-monitor convenience.

Verify:

- Character sheets remain current across windows.
- Dice results do not reroll when reopened.
- Pending decisions do not duplicate.
- Updates synchronize after reconnection.
- Revoked permissions immediately invalidate protected windows.
- Closing a secondary window does not destroy unrelated state.
- Layout restoration does not trap controls outside the visible screen.

Correct previously recorded problems with overlapping windows, inaccessible central views and truncated selectors.

Avoid occupying the entire map with permanently open tools.

## 7.7 Communication and Campaign history

Verify:

- Campaign Chat.
- Individual Session Chat.
- Private messages.
- NPC speech.
- G.O.D. narration.
- Shared handouts.
- Private information.
- Relevant gameplay history.
- Chronicle records.
- Award corrections.

A completed Session must remain reviewable under its Campaign.

The G.O.D. must be able to review meaningful Session events when planning future adventures or awarding missed experience.

Preserve appropriate audience restrictions.

Do not expose private messages to unauthorized participants merely because a Session has ended.

Verify existing voice feasibility conclusions and document outstanding requirements.

Do not introduce microphone capture, audio recording, external voice infrastructure or paid voice services during this assignment.

---

# 8. PASS 10C — MECHANICAL VERIFICATION AND CORRECTION

Create a complete mechanical coverage matrix.

For each applicable mechanic identify:

- Authoritative rule source.
- Current implementation.
- Shared calculation service.
- Simulator coverage.
- Live gameplay coverage.
- Available automation.
- Manual intervention.
- Known exceptions.
- Test evidence.

The simulator and live Tabletop must agree for equivalent authorized inputs.

Do not treat simulator success alone as evidence of completed live gameplay.

## 8.1 Character and Creature mechanics

Verify correct integration of:

- Attributes.
- Derived statistics.
- Skills.
- Character levels.
- Applicable racial characteristics.
- Creature characteristics.
- Body parts.
- Injuries.
- Health.
- Mana.
- Movement.
- Equipment.
- Inventory.
- Existing progression systems.

Verify Character changes are reflected correctly in active gameplay through established synchronization rules.

Do not create competing copies of Character state.

Prevent Campaign occurrences from unintentionally modifying permanent Creature definitions.

## 8.2 Percentile dice

Serrian Tide uses percentile dice exclusively.

Use the existing authoritative percentile interpretation and 2d10 presentation.

Verify:

- Public rolls.
- Private rolls.
- G.O.D.-only rolls.
- Selectively shared results.
- Physical dice entry permissions.
- Requested checks.
- Group checks.
- Opposed checks.
- Secret checks.
- Corrections.
- Reopened results.
- Roll history.

The G.O.D. sees all rolls.

Players may selectively share their private results through the approved workflow.

Preserve the approved percentile edge-case interpretation.

Never introduce d20 mechanics or unrelated dice conventions.

## 8.3 Initiative and combat timing

Reverify all confirmed owner decisions.

- Calculated Initiative.
- Continuous progression.
- Independent Round transitions.
- Unlimited positive accumulation.
- Negative balance carryover.
- Holding.
- Passing.
- Defending.
- Repeated actions.
- Affordability.
- Actual departure.
- Reinforcements.
- Late arrival.
- Disconnection.
- Paralysis.
- Proportional recovery.
- Interrupted commitments.
- Outstanding work.
- Independent released effects.
- Simultaneous completion.
- Conflicting opposed outcomes.

Preserve the confirmed examples:

12 becomes 24 after holding.

24 becomes 36 after holding again.

12 minus 5 defending becomes 19 after the next allocation.

-2 plus 12 becomes 10.

A paralyzed participant remains at the frozen balance.

Recovery halfway through a Round at -2 with an allocation of 12 produces 4.

Use the established common Round model and approved rounding.

Do not introduce arbitrary time limits or conventional turn-based restrictions.

## 8.4 Movement

Verify:

- Free roaming outside combat.
- Keyboard movement.
- Click-to-move.
- Appropriate touch input.
- Tactical movement.
- Exact physical distance.
- Map calibration.
- Diagonal movement.
- Per-step Initiative rounding.
- Occupancy.
- Large Creature footprints.
- Obstacles.
- Injury modifiers.
- Interrupted movement.
- Legal map transitions.
- Reinforcement arrival.
- Applicable terrain restrictions.

Interrupted movement consumes the committed current step without charging unstarted steps.

Canceling a preview must have no mechanical cost.

Verify geometric movement does not disclose hidden information.

## 8.5 Combat resolution

Verify applicable existing mechanics for:

- Melee combat.
- Ranged combat.
- Unarmed combat.
- Firearms.
- Ammunition.
- Reloading.
- Grappling.
- Escaping grapples.
- Attacks.
- Defensive reactions.
- Interruptions.
- Hit locations.
- Armor.
- Protection.
- Soak.
- Damage.
- Injuries.
- Incapacitation.
- Death.
- Healing.
- Supported forced movement.
- Equipment changes.
- Conditions.
- Supported special actions.

Verify exact calculation ordering against authoritative source material.

Verify injury consequences influence subsequent applicable actions.

Verify committed outcomes occur exactly once.

## 8.6 Spells, abilities and effects

Verify actual authored spell and ability records.

Include applicable:

- Eligibility.
- Resource costs.
- Mana.
- Targeting.
- Distance.
- Area of effect.
- Casting time.
- Interruptions.
- Released effects.
- Sustained effects.
- Resistance.
- Duration.
- Stacking.
- Expiration.
- Resulting consequences.

Distinguish fully defined mechanical effects from prose-only effects.

Preserve manual adjudication where authoritative data is insufficient.

Do not fabricate spell behavior.

Do not redesign the spell creation system.

## 8.7 Automation and authority

Verify manual, assisted and automatic gameplay where supported.

The G.O.D. must be able to independently control applicable:

- Initiative progression.
- Round progression.
- NPC behavior.
- Creature behavior.
- Movement.
- Targeting.
- Attack resolution.
- Defense.
- Damage.
- Conditions.
- Environmental consequences.
- Interaction approvals.
- Rewards.

Verify the G.O.D. can pause, intervene, take over and return control without duplicating committed outcomes.

Automated participants must not use privileged knowledge.

Automation must pause for unresolved choices and unsupported mechanics.

Do not introduce external AI.

## 8.8 Commerce and inventory

Verify:

- Merchant stock.
- Player purchases.
- Player sales.
- Currency.
- Equipment.
- Item transfers.
- Containers.
- Loot.
- Unique items.
- Concurrent transactions.
- Interrupted transactions.
- Inventory restrictions.
- Persistence across Sessions.

Verify the merchant cannot sell the same final item twice.

Verify Campaign merchant changes remain independent from original World definitions.

Do not introduce real-money commerce.

## 8.9 Environmental mechanics

Verify:

- Fog of war.
- Remembered terrain.
- Unexplored terrain.
- Lighting.
- Darkness.
- Individual vision.
- Shared presentation.
- Personal line of sight.
- Moving light sources.
- Doors and walls.
- Secret locations.
- Detection.
- Sound clues.
- Hidden actors.
- Traps.
- Hazards.
- Existing environmental effects.

Check actual server responses and asset authorization.

An interface hiding information visually is insufficient if unauthorized data was already delivered.

## 8.10 Experience, rewards and progression

Verify the complete G.O.D. workflow for:

- Reviewing qualifying events.
- Awarding experience.
- Correcting missed experience.
- Reviewing prior awards.
- Distributing supported treasure.
- Assigning permitted rewards.
- Preventing duplicate awards.
- Applying appropriate Character progression.

Preserve existing authoritative progression mechanics.

Do not introduce invented experience formulas or unauthorized automatic leveling.

---

# 9. PASS 10D — COMPLETE TRADITIONAL ADVENTURE TESTING

Build or reuse a representative disposable test Campaign using genuine existing application services and normal workflows.

Create an end-to-end owner walkthrough.

Use real authenticated browser sessions.

Synthetic fixtures may support setup and deterministic test conditions.

The primary gameplay walkthrough must demonstrate ordinary user-facing controls.

Do not use direct database edits or hidden developer operations as substitutes for required gameplay actions.

## Adventure A — Completely improvised

A G.O.D. begins with virtually no preparation.

1. Open a Campaign.
2. Start a mapless Session.
3. Admit Players.
4. Introduce an improvised NPC.
5. Conduct a conversation.
6. Share a handout.
7. Request a percentile check.
8. Introduce an unexpected encounter.
9. Run mapless combat.
10. Award applicable rewards.
11. Record notes.
12. Close the Session.
13. Reopen its Campaign history.

## Adventure B — Mapped town

1. Select a published town map.
2. Establish an entrance.
3. Invite authenticated Players.
4. Begin independent exploration.
5. Split the party.
6. Visit separate buildings.
7. Visit an existing merchant.
8. Create an improvised merchant.
9. Purchase and sell equipment.
10. Conduct simultaneous conversations.
11. Discover hidden information.
12. Attempt a contested final-item purchase.
13. Enter a linked interior.
14. Reunite the party.
15. Preserve all resulting Campaign state.

## Adventure C — Dungeon and combat

1. Enter a linked dark location.
2. Activate an available light source.
3. Compare different Character perspectives.
4. Detect a concealed hazard.
5. Attempt an appropriate response.
6. Introduce multiple Creatures.
7. Start combat.
8. Preview and commit tactical movement.
9. Resolve an attack.
10. Resolve a defense.
11. Apply armor and injury.
12. Cast an eligible spell.
13. Resolve a supported interruption.
14. Resolve a grapple and escape.
15. Introduce a reinforcement.
16. Pause combat.
17. Take manual control of an automated opponent.
18. Resume automation.
19. Disconnect and reconnect a Player.
20. Conclude combat.
21. Examine and distribute loot.
22. Return to exploration.

## Adventure D — Prepared adventure with unexpected detour

Prove that preparation does not lock Players into a particular route.

The Players abandon the planned sequence.

The G.O.D. must be able to:

- Introduce new content.
- Change locations.
- Create encounters.
- Move participants.
- Save temporary NPCs.
- Return to previously prepared content.
- Preserve unrevealed information.
- Continue the adventure normally.

## Adventure E — Multi-Session persistence

Conduct at least three successive Sessions within one disposable Campaign.

Verify continuity of applicable:

- Character identity.
- Creature occurrence identity.
- Injuries.
- Equipment.
- Inventory.
- Currency.
- Merchant stock.
- NPC changes.
- Opened containers.
- Environmental state.
- Discovered locations.
- Exploration memory.
- Campaign notes.
- Experience awards.
- Chronicle.
- Session communication.
- Approved map revisions.

Prove a subsequent Session begins from the appropriate persisted Campaign state.

## Adventure F — Owner acceptance journeys

Execute all applicable original demonstration and acceptance journeys defined in the master plan.

Include the original ten essential journeys.

Include applicable later journeys concerning:

- Split-party exploration.
- G.O.D. intervention.
- Prepared gameplay.
- Improvised gameplay.
- Mapless gameplay.
- Recovery.
- Existing Campaign adoption.
- Player perspective.
- Authorization.
- Multiplayer.

Identify individual requirements reserved for future Blueprint, commercial or unattended adventure passes.

Do not implement those future systems during Pass 10.

---

# 10. PASS 10E — PERFORMANCE, SECURITY AND RELIABILITY

## 10.1 Multiplayer qualification

Test independently authenticated sessions with:

- 2 participants.
- 5 participants.
- 12 participants.

Exercise realistic concurrent activity.

Include:

- Movement.
- Chat.
- NPC interaction.
- Merchant interaction.
- Inventory updates.
- Dice.
- Combat.
- Visibility updates.
- Pending decisions.
- Reconnection.

Measure actual:

- Update latency.
- Reconnection latency.
- Missed-event recovery.
- Duplicate delivery.
- Server errors.
- Browser errors.
- Resource consumption.
- Subscription cleanup.
- Database contention.

Compare results against preceding verified baselines.

Record actual measurements and meaningful regressions.

Do not describe local browser testing as wide-area internet testing.

## 10.2 Extended gameplay

Conduct a representative sustained gameplay exercise covering repeated:

- Scene transitions.
- Map changes.
- Combat encounters.
- Inventory changes.
- Dice rolls.
- Panel opening and closing.
- Participant transfers.
- Reconnection.
- Session transitions.

Inspect for:

- Memory growth.
- Abandoned subscriptions.
- Repeated event listeners.
- Excessive rendering.
- Stale state.
- Accumulating network requests.
- Slow database queries.
- Unnecessary asset loading.

Correct demonstrated regressions.

Avoid speculative optimization that destabilizes working functionality.

## 10.3 Security and permission integrity

Verify direct server authorization for every relevant operation.

Include:

- Unauthorized Character access.
- Unauthorized Campaign access.
- Unauthorized map access.
- Unauthorized artwork access.
- Hidden NPC information.
- Private notes.
- Private checks.
- Private handouts.
- Unauthorized merchant manipulation.
- Forged resource expenditure.
- Stale actions.
- Repeated action submissions.
- Revoked invitations.
- Revoked memberships.
- Secondary windows after permission changes.
- Player attempts to invoke G.O.D. actions.

Preserve existing authorization boundaries.

Do not weaken established protections for convenience.

## 10.4 Failure and recovery

Exercise:

- Browser refresh during active gameplay.
- Lost connections.
- Multiple tabs.
- Server restart.
- Interrupted transactions.
- Pending defensive responses.
- Combat pause.
- Session closure.
- Changed permissions.
- Temporarily unavailable maps.
- Changed approved map revisions.
- Stale inventory and merchant information.

No duplicate damage, resource expenditure, rewards, items, Initiative or committed actions.

Preserve meaningful unsaved work wherever supported.

---

# 11. VISUAL AND USABILITY FINALIZATION

Preserve the current owner-approved visual direction and any completed authorized visual upgrades.

The intended Tabletop is a straightforward traditional virtual tabletop using attractive top-down 2D pixel artwork.

It should feel like sitting at a gaming table.

It must not become an unnecessarily complicated video game interface.

Preserve:

- Actual website themes.
- Existing shared components.
- Compact information layouts.
- Appropriate typography.
- Animated navigation assets where already approved.
- Readable maps.
- Existing pixel-art presentation.
- Appropriate lighting.
- Accessible controls.
- Keyboard navigation.
- Touch support where applicable.

Do not replace compact Character, skill, race or reference information with unnecessarily long scrolling pages.

Do not redesign the entire website.

Do not introduce additional preview-only implementations for previously approved ordinary gameplay functionality.

Integrate completed functionality into its actual intended interface.

Verify the eight approved screen families:

1. G.O.D. Preparation.
2. G.O.D. Active Gameplay.
3. Player Exploration.
4. Player Combat.
5. Mapless Table.
6. Percentile Dice Tray.
7. G.O.D. Combat.
8. Narrative View.

Compare actual workflow, readability and functionality against the approved design documentation.

Capture real implementation screenshots.

Verify Serrian Tide, Classic and supported custom appearance behavior.

Do not hardcode an unrelated Tabletop palette.

---

# 12. PASS 10F — PERMANENT FUTURE REBUILD REFERENCE

Create a permanent Tabletop reference package within the repository documentation.

This package will serve as the authoritative functional specification for a future clean website rebuild.

Do not begin the rebuild during this assignment.

## 12.1 Functional reference

Document every completed traditional Tabletop feature.

For each feature record:

- Purpose.
- Intended user.
- Entry point.
- Required permissions.
- Preconditions.
- Ordinary workflow.
- Expected result.
- Error handling.
- Relevant server services.
- Data dependencies.
- Automated test coverage.
- Known limitations.

## 12.2 Mechanical reference

Document each authoritative gameplay calculation and resolution workflow.

Include:

- Rule source.
- Inputs.
- Calculation location.
- Outputs.
- Rounding behavior.
- Eligible modifiers.
- Resource changes.
- Timing.
- Exceptions.
- Manual ruling requirements.
- Representative verified examples.

Preserve evidence demonstrating equivalent simulator and live behavior.

## 12.3 Database compatibility reference

Create an inventory of every database table and significant data relationship used by Tabletop.

Include dependencies outside the Tabletop feature directory.

Document applicable:

- Primary keys.
- Foreign keys.
- Ownership.
- Account associations.
- Character associations.
- Campaign associations.
- World associations.
- Map revision references.
- Creature occurrence identities.
- Artwork references.
- Inventory relationships.
- Currency records.
- Equipment records.
- Session history.
- Combat history.
- Visibility memory.
- Chronicle records.
- Permission relationships.
- JSON structures.
- Versioned payloads.
- Historical records still requiring preservation.

Identify which records are permanent, which are runtime state, and which are derived or safely reproducible.

Identify relationships not explicitly enforced by database constraints.

Do not export private production data, credentials or sensitive content into documentation.

## 12.4 Future migration requirements

The preferred future architecture should reuse the existing database schema wherever reasonably practical.

Do not assume a complete database conversion is necessary.

Document compatibility requirements for any future application replacement.

Include verification methods for:

- Record counts.
- Stable identifiers.
- Foreign-key integrity.
- Ownership preservation.
- Character statistics.
- Existing Campaigns.
- Previously created content.
- Artwork and file references.
- Inventory identity.
- Historical records.
- Permission preservation.
- Original database interpretation.
- Read, edit, save and reopen behavior.

Identify potential conversion problems without changing the existing schema solely for future convenience.

Create supported read-only verification utilities or automated checks where practical using disposable fixtures.

The eventual rebuild must have measurable evidence of one-for-one data preservation.

## 12.5 Reusable component inventory

Identify components suitable for reuse in a future presentation or architecture replacement.

Classify:

- Gameplay calculations.
- Rule engines.
- Validation services.
- Authorization services.
- Database repositories.
- Synchronization services.
- Atlas rendering components.
- Inventory and commerce services.
- Character calculations.
- Combat simulation.
- UI components.
- Artwork and visual assets.
- Tests and fixtures.

Identify unnecessary coupling between presentation, database and mechanics.

Document recommended extraction boundaries where useful.

Do not perform an unrelated architectural rewrite.

## 12.6 Visual reference

Create an indexed gallery of real working screens.

Include representative:

- G.O.D. Preparation.
- Quick Start.
- Active gameplay.
- NPC creation.
- Creature placement.
- Player exploration.
- Shops.
- Inventory.
- Character inspection.
- Dice.
- Handouts.
- Narrative gameplay.
- Combat.
- Initiative.
- Reactions.
- Automation.
- Lighting.
- Fog.
- Discovery.
- Rewards.
- Session closure.
- Campaign history.

Use existing artifact policies.

Keep permanent documentation paths portable.

Do not rely exclusively on absolute local developer-machine paths.

## 12.7 Future architectural improvement register

Document separately:

- Unnecessary complexity.
- Difficult maintenance areas.
- Duplicated responsibilities.
- Confusing user workflows.
- Performance constraints.
- Data ownership problems.
- Unnecessary coupling.
- Known historical compromises.

Classify each as:

- Corrected during Pass 10.
- Remaining current defect.
- Future improvement.
- Candidate for eventual rebuild.

Do not silently classify a material current gameplay defect as a future improvement to avoid fixing it.

---

# 13. DATA PRESERVATION AND DEPLOYMENT REQUIREMENTS

Preserve all existing legitimate user and Campaign data.

Do not remove historical migration files.

Do not change existing migration checksums.

Avoid unnecessary schema changes.

Where a new migration is genuinely required:

- Use the established migration process.
- Integrate with serrian-update.
- Preserve existing records.
- Update reviewed migration eligibility.
- Verify populated database upgrades.
- Verify backup and independent restoration.
- Verify rollback.
- Verify safe interruption recovery.
- Verify repeated execution.
- Verify retained ownership and authentication.
- Verify artwork and file restoration.

Use the actual current qualified ledger as the baseline.

All destructive and recovery testing must use owned disposable environments.

Do not modify shared DEV or Production.

Do not migrate owner databases.

Do not deploy.

---

# 14. TESTING EFFICIENCY AND USAGE MANAGEMENT

The owner explicitly requests efficient use of development and testing resources.

Maintain full required verification standards.

Avoid unnecessary repetition.

At the beginning of the assignment:

- Review existing successful evidence.
- Determine which evidence remains valid.
- Identify affected dependencies.
- Establish the required focused and final verification matrix.

During implementation:

- Run focused tests for affected systems.
- Reuse existing test harnesses.
- Reuse representative fixtures where isolation remains reliable.
- Preserve valid completed checkpoints.
- Avoid rebuilding unchanged systems unnecessarily.
- Avoid repeating identical browser journeys without a specific reason.
- Avoid regenerating unchanged screenshot galleries.
- Avoid repeated full-suite execution after superficial changes.
- Avoid repeated hosted publication rehearsals for intermediate local checkpoints.

When a test fails:

- Diagnose the actual failure.
- Correct the underlying issue.
- Rerun the affected verification.
- Expand verification when dependencies warrant it.

Consolidate full regression, publication and installed-updater qualification around the final release candidate where permitted by existing repository requirements.

Do not weaken, remove, skip or falsify mandatory checks.

Do not reduce actual verification quality.

Do not repeatedly output large unchanged status reports.

Provide meaningful updates at major checkpoints.

---

# 15. PASS 10G — FINAL QUALIFICATION

Complete applicable final repository requirements, including:

- Type checking.
- Lint.
- Unit tests.
- Existing rule regressions.
- Combat simulator tests.
- Live combat verification.
- Inventory and commerce integrity.
- Character and Creature integration.
- Atlas regression.
- Multiplayer testing.
- Visibility and privacy.
- Permission enforcement.
- Environmental mechanics.
- Complete adventure testing.
- Database compatibility.
- Optimized browser testing.
- Production build.
- Recovery and restoration.
- Required Ubuntu verification.
- GitHub validation.
- Signed publication.
- Independent image verification.
- Installed updater qualification.

Maintain actual evidence.

Record failures, corrections and remaining limitations.

Verify the exact final commit.

Verify that the updater selects the intended qualified release.

Do not represent source publication as deployment.

Preserve a qualified recovery point.

---

# 16. OWNER PLAYTEST PACKAGE

Provide an ordinary-language owner walkthrough.

The owner should be able to conduct an actual playtest without reading technical documentation.

Include:

1. How to update the isolated test installation safely.
2. How to create a test Campaign.
3. How to associate a World.
4. How to select a published map.
5. How to create or select Characters.
6. How to invite Players.
7. How to add existing Creatures.
8. How to create an improvised NPC.
9. How to add a merchant.
10. How to begin a Session.
11. How to explore.
12. How to enter buildings.
13. How to purchase equipment.
14. How to initiate a skill check.
15. How to start combat.
16. How to manage Initiative.
17. How to intervene in automation.
18. How to resolve an encounter.
19. How to award experience.
20. How to close and resume a Session.
21. How to review the Campaign Chronicle.

Include a suggested short test adventure using ordinary existing application capabilities.

If practical, provide a disposable demonstration Campaign fixture or supported creation procedure.

Do not insert demonstration content into the owner's actual database.

Keep owner playtesting and owner acceptance separate from automated technical qualification.

---

# 17. COMPLETION CRITERIA

Pass 10 may be reported technically complete only when:

- Approved traditional Tabletop functionality has been reconciled.
- Previously missing in-scope functionality has been addressed.
- Ordinary gameplay workflows are accessible.
- Major mechanical calculations are verified against authoritative sources.
- Unsupported mechanics are explicitly classified.
- Manual adjudication works where intended.
- Authentication and permission boundaries hold.
- Complete mapped adventures work.
- Complete mapless adventures work.
- Improvised adventures work.
- Prepared adventures work.
- Multiple Sessions preserve Campaign state.
- Multiplayer recovery works.
- Material data integrity issues are resolved.
- Rebuild reference documentation exists.
- Owner walkthrough exists.
- Required release qualification passes.

Do not mark a partially implemented feature complete merely because a related test passes.

Do not describe intentional manual gameplay as missing automation when manual resolution is the approved design.

Do not describe missing implementation as intentional manual gameplay without supporting authority.

If unresolved source decisions prevent complete qualification, clearly identify them with concrete gameplay examples and complete all independent authorized work.

---

# 18. SCOPE EXCLUSIONS

This assignment does not authorize:

- Pass 11 adventure blueprint implementation.
- Pass 12 unattended adventure systems.
- External AI integration.
- New voice infrastructure.
- Audio recording.
- Real-money Store implementation.
- Payment processing.
- Subscription systems.
- Entire website replacement.
- Database replacement.
- Complete Atlas redevelopment.
- Spell creator redesign.
- Unrelated visual experimentation.

Preserve existing authorized changes in these areas without expanding their scope.

---

# 19. AUTONOMOUS EXECUTION

Proceed through all authorized phases without requesting routine approval between checkpoints.

Use authoritative repository records and confirmed owner decisions.

Exercise reasonable independent judgment on implementation details.

When a genuine unresolved gameplay decision arises:

- Document the precise issue.
- Provide a concrete gameplay example.
- Explain the consequence.
- Preserve manual adjudication where appropriate.
- Continue independent authorized work.

Do not invent a permanent mechanical rule to avoid asking a necessary question.

Do not halt the entire assignment over a narrow unresolved dependency.

Do not defer straightforward corrections that are clearly within this assignment.

---

# 20. FINAL DELIVERY REPORT

Provide a concise owner-facing summary containing:

1. Pass 10A through 10G status.
2. Overall traditional Tabletop readiness.
3. Features completed.
4. Previously missing features restored.
5. Defects discovered and corrected.
6. Mechanical coverage results.
7. Remaining manually adjudicated mechanics.
8. Outstanding owner decisions.
9. Multiplayer measurements.
10. Performance findings.
11. Complete adventure test results.
12. Multi-Session persistence results.
13. Known limitations.
14. Future rebuild reference locations.
15. Database compatibility findings.
16. Database migration requirements.
17. Exact commit hashes.
18. GitHub workflow results.
19. Signed release and updater verification.
20. Screenshot gallery.
21. Owner playtest instructions.
22. Readiness assessment for Pass 11.

Clearly distinguish:

- Verified complete.
- Technically implemented but requiring owner review.
- Intentionally manual.
- Incomplete.
- Blocked.
- Reserved for later passes.

Update all permanent progress documentation before final delivery.

Stop before Pass 11.

The objective is a complete, reliable and enjoyable traditional Serrian Tide virtual tabletop that the owner can actually use to run an adventure.

The resulting implementation must also provide a trustworthy mechanical, functional, visual and database compatibility reference for future website development.

Begin after completing the current authorized assignment.