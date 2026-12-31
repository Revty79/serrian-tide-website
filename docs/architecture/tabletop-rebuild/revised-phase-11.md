# SERRIAN TIDE — REVISED PHASE 11
## Adventure Authoring, G.O.D. Control and Assisted Exploration

This directive supersedes all previous Phase 11 roadmaps,
including the previously proposed 11B through 11G passes.

Phase 12 is completely deferred until after initial launch
and subsequent owner authorization.

Our immediate objective is to finish the traditional tabletop
experience, prepare for meaningful playtesting and move toward
launch.

We are NOT building an RPG Maker within the Serrian Tide
website.

The G.O.D. remains responsible for storytelling, adjudication,
improvisation and narrative progression.

The tabletop provides tools that support those responsibilities.

# 1. EXECUTION INSTRUCTIONS

Review the current repository, previous implementation reports,
existing architecture, accepted owner rulings and completed
Phase 11A work before modifying anything.

Preserve completed functionality and existing data.

Do not restart Phase 11A.

Do not introduce duplicate adventure preparation systems,
map editors, combat engines, inventory systems, NPC libraries,
dice engines or parallel campaign structures.

Extend existing systems wherever reasonably possible.

Execute the following revised passes in order:

- 11A — Existing Adventure Blueprint foundation.
- 11B — Assisted Exploration and G.O.D. Event Controls.
- 11C — Traditional Adventure Authoring.
- 11D — Adventure Validation and Packaging Readiness.

Phase 11A should receive an integration review only unless
a genuine defect or missing requirement prevents continuation.

You may proceed autonomously through 11B, 11C and 11D,
provided each preceding pass has been implemented and
successfully validated.

Record a distinct implementation checkpoint and completion
report for each pass.

Do not begin Phase 12.

Do not modify the separate Claude repository.

Do not deploy to production or modify production databases.

# 2. CORE DESIGN PRINCIPLES

The tabletop must support both prepared and improvised play.

A G.O.D. must remain capable of creating a session, inviting
players and beginning play without preparing an adventure,
programming events or constructing complicated workflows.

All new preparation functionality must be optional.

The system should assist the G.O.D. in recognizing important
events without taking control of the narrative.

Preserve free exploration outside Initiative-based combat.

Preserve established Initiative rules during combat.

Preserve existing G.O.D. override authority.

Players should never be required to understand programming
concepts to participate in an adventure.

Use the existing visual language, navigation, help systems
and workspace conventions.

Avoid unnecessary scrolling, overlapping windows, excessive
configuration panels and technical terminology.

# 3. PHASE 11A — INTEGRATION REVIEW

Preserve the existing private Adventure Blueprint system.

Verify that it supports:

- Reusable adventure preparation.
- Independent campaign copies.
- Published Atlas map references.
- Scenes and optional locations.
- Prepared encounters.
- NPCs and creatures.
- Handouts and illustrations.
- G.O.D.-only information.
- Adventure introductions.
- Independent campaign progression.
- Editing without changing previously instantiated copies.

Specifically investigate the relationship between traditional
G.O.D. preparation and Adventure Blueprints.

A G.O.D. should be able to prepare material through ordinary
session preparation and reuse eligible prepared material
within an adventure without manually recreating everything.

Where practical, provide straightforward actions such as:

- Save as Adventure.
- Add to Adventure.
- Use in Campaign.
- Prepare Session from Adventure.

Do not create a competing preparation workspace.

Preserve privacy when converting existing campaign material.

Never include player-private information, actual session
history, private communications, campaign-specific character
state or undisclosed information belonging to another user
in reusable adventure content.

# 4. PHASE 11B — ASSISTED EXPLORATION AND EVENT CONTROLS

## 4.1 Interaction modes

Provide three interaction resolution modes.

MANUAL

The G.O.D. handles the interaction using existing narrative
and mechanical controls.

ASSISTED

The system recognizes the interaction, prevents applicable
actions from proceeding beyond the unresolved event and
privately requests G.O.D. adjudication.

AUTOMATIC

The system resolves the interaction according to existing
configured rules and permitted automation.

Assisted should be the initial default for consequential
interactions unless an established campaign setting overrides it.

Allow the G.O.D. to configure campaign defaults and individual
interaction exceptions.

Do not introduce a general-purpose programming language,
visual node editor or arbitrary scripting system.

## 4.2 Supported interactions

Integrate with existing systems wherever applicable:

- Concealed traps.
- Pressure plates.
- Hazardous locations.
- Treasure chests and containers.
- Locked and unlocked doors.
- Secret entrances.
- Significant items and treasure.
- Encounter boundaries.
- Existing environmental interactions.
- Shops and merchants.
- Important NPC interactions.
- Manually designated G.O.D. notification areas.
- Puzzle mechanisms.

Ordinary movement and routine interactions should remain
fluid where no adjudication is required.

Do not require G.O.D. approval for every ordinary action.

## 4.3 Movement interruption

This is a critical requirement.

Movement must evaluate applicable events along the actual
legal movement path rather than checking only the destination.

Example:

A player runs across a room toward a treasure chest.

A concealed pressure plate exists halfway across the room.

The player must not reach or open the chest before the
pressure plate interaction is resolved.

When the pressure plate is reached:

- Stop movement at the correct triggering location.
- Prevent movement beyond the unresolved event.
- Suspend dependent queued actions.
- Notify the G.O.D. privately.
- Preserve the appropriate movement state.
- Allow the G.O.D. to adjudicate the event.
- Resume, cancel or revise movement as appropriate.

Respect established rules regarding interrupted movement,
Initiative expenditure and unfinished actions.

Forced interruption charges the current interrupted movement
step according to confirmed rules.

Do not charge subsequent unentered steps.

Voluntary cancellation charges only movement already spent.

Do not charge ordinary free exploration as though it were
Initiative combat.

Movement and event resolution must remain server-authoritative.

Protect against rapid clicking, queued movement, stale
client state, duplicate submissions, reconnects and multiple
simultaneous participants.

Do not allow fast movement or animation timing to bypass
a relevant event.

Preserve accurate sprite rendering and movement animation.

## 4.4 G.O.D. event notifications

Provide a clear, unobtrusive G.O.D. event notification system.

Each pending event should make the following available
where applicable:

- Involved character.
- Scene and location.
- Triggering action.
- Relevant object or hazard.
- Prepared G.O.D. instructions.
- Applicable mechanics.
- Relevant rolls and results.
- Suggested consequences.
- Available resolution actions.

The G.O.D. must be able to:

- Resolve normally.
- Request a roll.
- Allow a reaction.
- Narrate before resolution.
- Modify the outcome.
- Ignore or dismiss the event.
- Cancel or resume the interrupted action.
- Reveal selected information to players.

Keep hidden information private.

Do not expose concealed traps or secret information through
client payloads, map markers, error wording or notifications.

If multiple events occur, preserve their order and provide
clear access to unresolved events.

## 4.5 G.O.D. pause controls

Provide the ability to pause:

- An individual participant.
- A particular scene.
- The entire session.

Allow the appropriate scope to be resumed independently.

While paused, affected players must not be able to bypass
the pause through another gameplay interface.

Preserve access to appropriate non-mutating functionality,
including:

- Session communication.
- Character sheet viewing.
- Existing shared handouts.
- Previously revealed information.

The G.O.D. must retain access to adjudication and correction
controls.

Preserve pending pauses and unresolved decisions across
refreshes, reconnects and recoverable service interruptions.

Integrate with existing Initiative, timing and session
authority systems without creating a second timing engine.

## 4.6 Active searching for traps

Players must be able to deliberately declare that they
wish to search for traps or concealed dangers.

Support appropriate search targets, including:

- A particular object.
- A chest or container.
- A door.
- A floor tile or location.
- A selected area.
- A proposed movement path.

Resolve searches using existing Serrian Tide Skills,
attributes, percentile mechanics and applicable modifiers.

Use existing character capabilities and authoritative
rule definitions.

Do not invent new Skills or numerical formulas.

The G.O.D. must be able to adjust relevant circumstances,
difficulty and resolution where permitted.

A successful search should allow the character to discover
the appropriate concealed information.

Additional successes may provide additional information
when supported by existing rules or G.O.D. adjudication.

A failed search must not disclose whether an undiscovered
trap actually exists.

Searching an empty location and unsuccessfully searching
a trapped location must not leak the difference through
technical responses.

Detection does not automatically disable a trap.

## 4.7 Passive detection

Passive detection is a campaign-configurable G.O.D. choice.

The G.O.D. must be able to enable or disable passive
detection.

Some G.O.D.s will require players to explicitly declare
that they are searching.

Others will allow characters to notice that something
appears unusual without deliberately searching.

When passive detection is enabled:

- Use the appropriate existing Perception capability
  where available.
- Use Wisdom where applicable when the relevant Perception
  capability is unavailable.
- Use existing Serrian Tide percentile resolution.
- Preserve concealed roll information.
- Give the G.O.D. control over what is revealed.

A successful passive detection may indicate that something
seems unusual, suspicious or dangerous.

It should not automatically reveal the precise trigger,
complete mechanism or disarming instructions.

Where movement would immediately carry the character into
a detected danger, provide the opportunity to adjudicate
the warning before that movement proceeds.

When passive detection is disabled, do not grant unsolicited
detection rolls.

Avoid repeated automatic checks on every animation frame,
movement update or unchanged location.

Do not invent numerical detection ranges, penalties or
bonuses without an existing authoritative rule.

## 4.8 Interacting with discovered traps

Where supported by existing mechanics, allow players to:

- Examine a discovered trap.
- Attempt to disarm it.
- Attempt to bypass it.
- Warn another participant.
- Mark the known danger.
- Deliberately activate it.
- Leave it alone.

The discovering character's knowledge should remain private
until appropriately shared or revealed by the G.O.D.

Do not grant the entire party automatic knowledge simply
because one character discovered something.

Traps affect every applicable participant within their
effective area, including Player Characters, NPCs and
Creatures.

Use existing Health, damage, resistance, armor, Soak,
injury and incapacitation resolution.

## 4.9 Containers, treasure and significant objects

Players should be able to express an intention to interact
without automatically receiving everything associated
with the interaction.

A G.O.D. must be able to narrate a discovery, request a
check or resolve a concealed hazard before contents are
revealed or transferred.

Respect existing inventory, ownership, encumbrance and
currency systems.

Prevent duplicate claims, duplicated loot and repeated
one-time rewards.

## 4.10 Cautious exploration

Support an explicit player intention to proceed cautiously
or search ahead where compatible with existing movement
and search mechanics.

Do not establish new movement penalties, automatic bonuses
or additional Initiative costs without an authoritative
rule.

If detailed cautious movement mechanics require additional
owner rulings, retain explicit searching and report those
questions separately.

# 5. PHASE 11C — TRADITIONAL ADVENTURE AUTHORING

Expand existing adventure preparation tools to support
the creation of professionally prepared tabletop adventures.

The objective is to create the digital equivalent of a
traditional published tabletop adventure with direct
integration into the existing gameplay systems.

## 5.1 Adventure information

Support:

- Title.
- Description.
- Cover artwork.
- Author information.
- Adventure introduction.
- Background and setting.
- Suggested party size.
- Suggested character capability or experience.
- Estimated play duration.
- Required resources.
- G.O.D. overview.
- Player-safe introduction.

Use existing content and artwork systems where possible.

## 5.2 Scenes and locations

Support:

- Prepared locations.
- Published Atlas map references.
- Read-aloud descriptions.
- G.O.D.-only notes.
- Hidden information.
- Suggested discoveries.
- Relevant NPCs.
- Prepared encounters.
- Optional locations.
- Suggested connections to other scenes.

Locations and scenes must remain accessible in any order
the G.O.D. chooses.

Do not enforce predetermined narrative progression.

## 5.3 NPC preparation

Support existing NPC records with optional adventure-specific:

- Personality guidance.
- Motivations.
- Secrets.
- Relationships.
- Knowledge.
- Suggested dialogue.
- Information they may reveal.

These are references for the human G.O.D.

Do not create automated conversation trees, AI-controlled
personalities or autonomous NPC programming.

## 5.4 Objectives and quests

Provide simple, manually managed adventure objectives.

Support:

- Main objectives.
- Optional objectives.
- Suggested outcomes.
- G.O.D.-controlled completion.
- Hidden objectives.
- Optional player-visible objectives.
- Suggested rewards.
- Campaign-specific progress.

Do not introduce a scripted quest engine.

The G.O.D. determines when an objective has been completed,
failed, changed or abandoned.

## 5.5 Traps, puzzles and secrets

Allow preparation of:

- Hidden traps.
- Triggering circumstances.
- Detection information.
- Suggested checks.
- Consequences.
- Puzzle descriptions.
- Clues.
- Solutions.
- Hidden passages.
- Treasure locations.

Integrate applicable prepared interactions with Phase 11B.

The G.O.D. must remain free to accept creative solutions
that were not anticipated by the adventure author.

## 5.6 Rewards and treasure

Support prepared suggestions for:

- Items.
- Currency.
- Experience.
- Other existing authorized rewards.
- Treasure distribution.

Rewards must respect existing ownership, inventory,
progression and authorization rules.

Do not automatically award rewards solely because an
objective has been marked complete unless the G.O.D.
has explicitly authorized that behavior.

## 5.7 Presentation

Support existing presentation tools for:

- Read-aloud text.
- Illustrations.
- Maps.
- Handouts.
- Letters.
- Documents.
- Player-safe descriptions.

Do not build cinematic editors, cutscene timelines,
scripted camera systems or video game presentation engines.

# 6. PHASE 11D — VALIDATION AND PACKAGING READINESS

## 6.1 Adventure validation

Provide a practical validation process identifying:

- Missing maps.
- Missing artwork.
- Broken references.
- Missing NPCs or Creatures.
- Missing Items.
- Invalid encounter references.
- Missing dependencies.
- Inaccessible resources.
- Invalid or incompatible content.
- Unintentionally exposed private information.

Clearly distinguish blocking problems from optional
recommendations.

Do not require every adventure to contain every type of
content.

A simple single-location adventure must remain valid.

## 6.2 Adventure testing

Allow an adventure author to verify prepared material
without damaging an existing live campaign.

Use isolated test records or existing safe preview
functionality.

Test actions must not permanently change the original
adventure, real player characters, live campaign inventories
or production records.

Provide appropriate G.O.D. and player-safe previews.

## 6.3 Reusable adventure packages

Prepare the existing Adventure Blueprint architecture for
future marketplace integration.

A reusable adventure should preserve its required content
references, permissions and dependencies.

Support independent campaign instances without modifying
the original adventure.

Identify content that cannot legally or technically be
included in a future distributable package.

Preserve creator ownership and distinguish references
from authorized distributable content.

Do not implement marketplace purchasing, payments, creator
payouts, public publishing or commercial licensing during
this phase.

Those systems will be integrated separately.

# 7. REQUIRED VALIDATION

Conduct meaningful automated, integration and browser
testing appropriate to each pass.

At minimum, demonstrate the following scenarios:

1. A G.O.D. starts an improvised game without an adventure.

2. A player runs toward a chest and is stopped at a concealed
   pressure plate halfway along the path.

3. The player cannot open the chest before the trap is
   adjudicated.

4. The G.O.D. receives the notification without exposing
   hidden information to other players.

5. A cautious player successfully searches for the trap
   before triggering it.

6. A failed search does not reveal a trap's existence.

7. A character discovers a trap without automatically
   informing everyone else.

8. Passive detection works when enabled.

9. Passive detection does not occur when disabled.

10. Individual, scene and session pauses operate correctly.

11. Multiple players interact with the same finite treasure
    without duplicating rewards.

12. An encounter begins through G.O.D. adjudication.

13. A prepared adventure is used independently by two
    different campaigns.

14. Changes in one campaign do not alter the other.

15. Refreshes and reconnects preserve pending decisions,
    pauses and authorized information.

16. Existing Initiative, combat, movement, animation and
    character functionality remain operational.

17. Private G.O.D. information remains inaccessible through
    player-facing interfaces and responses.

18. Existing records survive any required database
    migrations.

19. Manual, Assisted and Automatic resolution modes produce
    their intended behavior.

20. A prepared adventure can be completed through human
    G.O.D. narration without scripted progression.

Use existing 2d10 percentile mechanics and authoritative
Serrian Tide rules throughout applicable checks.

Do not report an unperformed test as successful.

# 8. EXPLICIT EXCLUSIONS

Do not implement:

- Phase 12.
- Autonomous adventure progression.
- G.O.D.-less gameplay engines.
- AI-driven storytelling.
- Automated branching dialogue.
- Visual programming languages.
- Node-based event programming.
- Cinematic editors.
- Scripted camera sequences.
- General-purpose game creation tools.
- Standalone RPG exports.
- Marketplace payment processing.
- Duplicate Atlas editors.
- Duplicate combat engines.
- Unapproved game-rule changes.

# 9. COMPLETION REPORT

At the completion of each pass, provide:

- Starting and ending commit references.
- Implemented functionality.
- Existing functionality reused.
- Database migrations and compatibility considerations.
- Tests executed and actual results.
- Remaining limitations.
- Unresolved owner decisions.
- Deviations from this directive.
- Known regressions or blockers.
- Instructions for owner playtesting.
- Integration notes for Claude.

At the end of Phase 11, provide a consolidated tabletop
playtesting readiness report.

Classify outstanding issues as:

- P0 — Critical security or data integrity problems.
- P1 — Playtesting blockers.
- P2 — Launch corrections.
- P3 — Post-launch improvements.

Conclude with one of the following assessments:

READY FOR OWNER PLAYTESTING

READY WITH DOCUMENTED LIMITATIONS

NOT READY FOR PLAYTESTING

Stop after completing Phase 11D and delivering the report.

Do not begin Phase 12.

# FINAL PRODUCT DIRECTION

The goal is to provide the freedom of traditional tabletop
roleplaying with the convenience of integrated digital tools.

Protect the human G.O.D.'s ability to narrate, improvise,
override mechanics and respond to unexpected player decisions.

Reward careful exploration and intelligent player choices.

Make prepared adventures reusable, convenient and suitable
for future creator distribution.

Keep ordinary tabletop gameplay accessible without requiring
extensive preparation.

Complete the tabletop, validate it and prepare it for
real-world owner playtesting.