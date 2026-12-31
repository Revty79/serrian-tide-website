# SERRIAN TIDE — OFFICIAL DEVELOPMENT DIRECTION CHANGE
## Phase 11 Scope Reduction and Initial Launch Preparation

This instruction supersedes previous Phase 11 and Phase 12
roadmaps wherever they conflict with this direction.

We have decided that Serrian Tide has reached the point
where our priority needs to shift toward completing,
stabilizing, testing and launching the existing platform.

We are developing a tabletop roleplaying platform. We
also intend to develop a separate RPG Maker in the future.

We do not want to delay the initial Serrian Tide launch
by developing extensive video game creation systems
within the tabletop.

## 1. PHASE 11 — IMMEDIATE SCOPE CHANGE

Complete any currently active Phase 11A work that supports
traditional tabletop adventure preparation.

Preserve completed work, existing functionality, database
records and reusable architectural foundations.

Do not begin the previously planned Phase 11B–11G passes.

If development has already entered those areas, stop
expanding them, preserve completed work safely and report
what has been implemented.

Do not remove functioning systems simply because their
future expansion has been deferred.

## 2. APPROVED TABLETOP FUNCTIONALITY

The following remain within the initial launch scope:

- Traditional campaign management.
- Adventure preparation and reusable adventure blueprints.
- G.O.D. preparation tools.
- Improvised sessions with minimal preparation.
- Maps, exploration and scene transitions.
- Character movement and animated sprites.
- Fog of war, lighting and visibility.
- NPC and creature placement.
- Prepared encounters.
- Initiative and combat.
- Existing game-rule automation.
- Equipment and inventory management.
- Spells and special abilities.
- Existing environmental interactions and traps.
- In-game shops and NPC interactions.
- G.O.D. notes, secrets and objectives.
- Session management, history and persistence.
- Multiplayer synchronization.
- Character sheets and dice rolling.
- Session communication.
- G.O.D. controls and manual overrides.

This list establishes the intended product boundaries.
It does not authorize speculative expansion or rebuilding
of every listed system.

## 3. DEFERRED UNTIL AFTER INITIAL LAUNCH

The following systems are officially deferred:

- Visual event programming.
- Node-based event editors.
- Automated branching dialogue trees.
- Advanced NPC behavior programming.
- Autonomous NPC decision-making.
- Scripted quest progression engines.
- Automated branching story engines.
- Cinematic and cutscene editors.
- Advanced programmable puzzle systems.
- Automated adventure scripting.
- Autonomous campaign progression.
- Extensive G.O.D.-less adventure automation.
- Standalone RPG creation or game export.
- AI-controlled G.O.D. functionality.
- The original Phase 12 solo and cooperative
  adventure automation roadmap.

Traditional multiplayer cooperative tabletop gameplay
remains fully within scope.

These deferred ideas remain valuable for future
development. Document them in a post-launch roadmap.

Do not implement them during initial launch preparation.

## 4. TABLETOP FEATURE FREEZE

Consider the tabletop substantially feature-complete
for the purposes of initial playtesting.

This is a development direction, not a declaration
that every existing feature has passed validation.

From this point forward, prioritize:

1. Broken functionality.
2. Incorrect game-rule implementation.
3. Missing essential gameplay mechanics.
4. Multiplayer reliability.
5. Data integrity.
6. Performance and responsiveness.
7. User experience and accessibility.
8. Visual consistency.
9. Security and stability.
10. Launch readiness.

Do not introduce significant new systems without
explicit owner approval.

Avoid unnecessary rewrites, speculative architecture
and unrelated refactoring.

## 5. GAME RULES

All confirmed owner rulings remain authoritative.

The tabletop feature freeze does not prevent correction
of incorrect rules or completion of essential established
gameplay mechanics.

Respect the owner's existing game system.

Do not invent replacement mechanics, numerical values,
progression systems or restrictions.

Where an existing rule is unclear, document the specific
question for the owner.

Do not allow unresolved questions to block unrelated
authorized work.

## 6. CODY — ORIGINAL DEVELOPMENT REPOSITORY

Complete the approved portions of Phase 11A.

Do not proceed into the previously planned Phase 11B–11G
or Phase 12 development.

Prepare the existing tabletop for meaningful human
playtesting.

Complete necessary security corrections and address
issues that prevent successful testing.

Claude's repository is intended to become the permanent
production website.

Avoid duplicating extensive correction work already
assigned to Claude unless required for current testing,
security or production stability.

Provide a clean handoff documenting:

- Completed functionality.
- Relevant commits.
- New database migrations.
- Reusable components.
- Known limitations.
- Outstanding gameplay problems.
- Anything Claude needs to integrate.

## 7. CLAUDE — FINAL PRODUCTION REPOSITORY

Continue the currently authorized work involving:

- Repository consolidation and cleanup.
- Integration of approved Cody functionality.
- Game-rule corrections.
- Database reconciliation.
- Wardrobe and character artwork.
- Existing website functionality.
- Production readiness.

Selectively integrate Cody's completed work.

Preserve corrections and improvements already made in
this repository.

Do not overwrite corrected game mechanics with older
implementations during integration.

Do not import deferred RPG Maker functionality merely
because it exists in another repository.

Maintain the existing separation between development
and production databases.

No production replacement or destructive migration
without explicit owner authorization.

## 8. TABLETOP PLAYTEST READINESS AUDIT

Perform an honest audit of the current tabletop.

Verify whether a real G.O.D. and multiple real players
can successfully complete the following workflow:

1. Create or select a campaign.
2. Invite players.
3. Create or select characters.
4. Associate characters with the campaign.
5. Prepare an adventure or start an improvised session.
6. Load an existing published map.
7. Place characters, NPCs and creatures.
8. Join the same live session.
9. Explore and interact with the environment.
10. Communicate and perform dice rolls.
11. Begin an encounter.
12. Resolve Initiative.
13. Perform movement, attacks and defenses.
14. Cast spells and use abilities.
15. Apply damage, injuries and healing.
16. Resolve unconsciousness and death.
17. Complete combat and return to exploration.
18. Manage rewards and progression.
19. Save and end the session.
20. Resume the session without losing progress.

Verify G.O.D. permissions, player permissions, private
information, synchronization, disconnects and reconnection.

Use actual integration and browser testing where possible.

Automated unit tests alone are insufficient evidence
of complete tabletop readiness.

Clearly distinguish tested functionality from unverified
or partially implemented functionality.

## 9. ISSUE CLASSIFICATION

Classify outstanding issues into these categories:

P0 — Critical
Security vulnerabilities, data loss, database corruption,
permission failures or application-breaking problems.

P1 — Playtesting blockers
Problems preventing a normal tabletop session from being
successfully conducted.

P2 — Launch corrections
Incorrect behavior, usability problems, visual defects
and reliability issues that should be corrected before
public release.

P3 — Post-launch improvements
Optional enhancements and future functionality.

Prioritize P0 and P1.

Do not turn P3 recommendations into immediate development
assignments.

## 10. REQUIRED COMPLETION REPORT

Provide a concise report containing:

- What is complete.
- What was actually tested.
- What remains unverified.
- What is broken.
- What is missing for normal tabletop gameplay.
- Outstanding P0, P1, P2 and P3 issues.
- Database and migration implications.
- Tests performed and actual results.
- Commit references.
- Recommended next steps.

Conclude with one of the following assessments:

READY FOR OWNER PLAYTESTING

READY FOR LIMITED PLAYTESTING WITH DOCUMENTED LIMITATIONS

NOT READY FOR PLAYTESTING

Explain the assessment honestly.

Do not automatically begin another major development
phase following the report.

## FINAL DIRECTION

Our immediate objective is to launch Serrian Tide with
a reliable, enjoyable, functional tabletop experience.

We want real players and real G.O.D.s testing the system
before committing substantial additional development
resources to new features.

Preserve future expansion opportunities without spending
initial launch resources implementing those expansions.

Finish what we have.
Make it work correctly.
Make it easy to use.
Get it ready for playtesting.