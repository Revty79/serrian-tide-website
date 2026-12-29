# CODY — TABLETOP PASS 7
# Living World, NPCs, Shops, Interactions and Improvised Gameplay

## ASSIGNMENT AND EXECUTION ORDER

Queue this assignment behind your current Pass 5 and Pass 6 work.

Do not interrupt, abandon or duplicate your current implementation, verification, publication or installed-updater testing.

Complete and report the current assignment first.

Once successfully verified, proceed autonomously through this entire Pass 7 assignment, including all four implementation phases and final qualification.

Stop before Pass 8.

---

# 1. OBJECTIVE

Transform the existing mapped multiplayer Tabletop into an interactive, explorable world where Players can independently explore locations, enter buildings, interact with NPCs, purchase equipment, discover objects and participate in improvised adventures.

The G.O.D. must be able to run a meaningful adventure with virtually no advance preparation.

A G.O.D. should be able to:

- Select a Campaign.
- Select an available map.
- Invite Players.
- Start a Session.
- Introduce NPCs, objects, merchants and discoveries as needed.
- Run the adventure entirely through improvisation if desired.

Prepared adventures must remain equally supported.

This is a virtual tabletop for Serrian Tide.

Keep the experience lightweight, intuitive and appropriate for traditional tabletop roleplaying.

Do not introduce unnecessary video game systems, mandatory quest structures, artificial progression systems or complicated management interfaces.

---

# 2. REQUIRED REPOSITORY REVIEW

Before implementation, review the current versions of:

- Tabletop master plan.
- Tabletop rebuild STATUS.md.
- Current roadmap and revised pass numbering.
- Decision records and owner rulings.
- Ten-page website theme design guide.
- Pass 3 through Pass 6 implementation reports.
- Worlds and Atlas architecture.
- Campaign ownership and revision architecture.
- Character and inventory systems.
- Existing merchant and commerce systems.
- Session communication and Chronicle systems.
- Multiplayer synchronization and authorization services.
- Existing interaction, encounter and preparation services.

Reconcile this assignment with the actual codebase.

Reuse existing authoritative systems wherever possible.

Do not create parallel inventory, currency, NPC, merchant, permission or map-authoring systems.

Document the implementation plan and checkpoint sequence permanently in the repository before beginning substantive changes.

---

# 3. PASS 7 ENTRY REQUIREMENTS

Verify the actual completion state of the preceding assignment.

Confirm the availability of:

- Authorized mapped Sessions.
- Campaign-specific map access.
- Published map revisions.
- Player and G.O.D. visibility boundaries.
- Character placement and movement.
- Free roaming.
- Multiplayer synchronization.
- Reconnection and recovery.
- Appropriate map and artwork permissions.

If a required dependency is incomplete, identify the precise gap.

Complete remaining work already authorized under the previous assignment before depending on it.

Continue independent Pass 7 work wherever possible.

Do not disguise missing dependencies with mock data, fake interactions or nonfunctional interface elements.

---

# 4. OWNER-CONFIRMED DESIGN DECISIONS

The following decisions are authoritative.

## 4.1 Interaction methods

Support both proximity-based interaction indicators and manual selection.

- Nearby eligible objects receive subtle indicators.
- Players may click or tap interactive objects.
- Provide a keyboard interaction shortcut.
- Provide equivalent touch controls.
- Do not automatically open ordinary interaction windows.
- Do not interrupt movement unnecessarily.
- Do not disclose hidden objects before discovery.

## 4.2 G.O.D. interaction control

Provide a readily accessible interaction control switch during active gameplay.

### Automatic mode

Players independently initiate and complete eligible interactions according to established permissions and rules.

### G.O.D.-controlled mode

Players request interactions.

The G.O.D. may:

- Approve.
- Deny.
- Manually resolve.
- Modify the proposed result where authorized.
- Request a relevant check.

The G.O.D. can switch modes during an active Session.

Individual interactions may have specific overrides.

Pending requests must survive reconnection and must never execute twice.

## 4.3 Interaction distance

Standard local interactions require the Character to be adjacent to the interaction target.

Include diagonal adjacency.

Support interaction with objects occupying the Character's current square where appropriate.

For larger objects and actors, measure adjacency against their occupied footprint or designated interaction points.

Respect walls, inaccessible boundaries, map levels and physical obstruction.

Do not permit interaction through walls simply because two squares are mathematically adjacent.

The G.O.D. retains manual adjudication authority.

## 4.4 Building entry

Support both:

- Automatic transition through eligible entrances.
- Explicit Enter interactions.

Allow the G.O.D. to configure the preferred behavior.

Respect locked entrances, hidden entrances, access restrictions and interaction control settings.

## 4.5 NPC conversations

Support both prepared dialogue and completely improvised conversations.

The G.O.D. can take over any NPC at any time.

Prepared dialogue is optional.

Support verbal roleplay without requiring typed dialogue.

No AI integration is authorized or required.

---

# 5. PASS 7A — ENVIRONMENTAL INTERACTIONS

Implement a shared server-authoritative interaction system integrated with existing Tabletop and Atlas infrastructure.

## Doors and entrances

Support appropriate existing map features and runtime interactions for:

- Opening and closing doors.
- Locking and unlocking.
- Using appropriate keys.
- Restricted entrances.
- Hidden entrances.
- Linked interior maps.
- Exiting buildings.
- Stairs and linked levels.
- Existing supported map transitions.

Maintain appropriate state across Players and reconnections.

An opened door should be reflected for other authorized Players.

Where supported by the map visibility model, update obstruction and visibility accordingly.

## Environmental objects

Support interaction with:

- Chests.
- Containers.
- Dropped items.
- Loot.
- Signs.
- Books.
- Letters.
- Furniture.
- Levers and switches.
- Searchable objects.
- Other supported interactive map features.

Use reusable interaction definitions rather than creating an unrelated implementation for every object type.

Support applicable actions such as:

- Examine.
- Open.
- Close.
- Read.
- Search.
- Take.
- Place.
- Use.
- Activate.
- Deactivate.

Only offer actions appropriate to the actual object and Character.

## Containers and items

Use existing inventory and item ownership services.

Support:

- Inspecting permitted contents.
- Taking individual items.
- Taking permitted quantities.
- Depositing items.
- Dropping items into the environment.
- Picking up eligible items.
- Transferring items through authorized workflows.

Respect existing inventory capacity, containment, ownership and equipment restrictions.

Prevent:

- Duplicate items.
- Simultaneous acquisition of the same unique item.
- Unauthorized removal.
- Invalid containment.
- Client-supplied inventory outcomes.

## Discovery and hidden information

The G.O.D. must be able to designate objects or information as:

- Publicly visible.
- Hidden.
- Discoverable.
- Restricted to selected Characters.
- G.O.D. only.

Support existing skill-check mechanisms where applicable.

Allow manual G.O.D. discovery and revelation.

Discovery may be individual or shared, as appropriate.

Hidden objects must not leak through:

- Interaction indicators.
- Tooltips.
- Network responses.
- Map payloads.
- Search results.
- Accessibility labels.
- Asset requests.
- Activity messages.
- Browser caches delivered to unauthorized Players.

## Skill checks

Integrate existing percentile check functionality with interactions.

Examples include:

- Searching a room.
- Examining an unusual object.
- Attempting to unlock a door.
- Discovering a hidden entrance.
- Identifying an item.

Use existing authoritative Serrian Tide skill records and rules.

Do not invent missing skills, difficulty formulas or success mechanics.

Where no authoritative rule exists, provide G.O.D. adjudication.

All dice remain exclusively Serrian Tide percentile dice using 2d10.

Never introduce d20 mechanics.

---

# 6. PASS 7B — NPCs AND IMPROVISATION

## Existing NPCs

Allow the G.O.D. to select and place authorized existing NPCs from the appropriate World, Campaign and preparation records.

Preserve the distinction between source definitions and Campaign-specific occurrences.

Changes during gameplay must never unintentionally modify an original World or official source record.

## Quick Add NPC

Provide an immediate Quick Add workflow from the active G.O.D. interface.

The G.O.D. must be able to create and place an NPC without leaving active gameplay.

Use progressive creation.

Initial creation should support:

- Name or placeholder name.
- Location.
- Optional appearance or sprite.
- Optional role.

Examples include:

- Merchant.
- Guard.
- Civilian.
- Innkeeper.
- Traveler.
- Custom role.

Do not require complete character creation.

Allow additional details to be added later:

- Description.
- Portrait.
- Appearance.
- Statistics.
- Skills.
- Equipment.
- Inventory.
- Dialogue.
- Relationships.
- Private notes.
- Merchant associations.
- Existing supported combat information.

An incomplete NPC must not automatically receive fabricated combat statistics or unsupported mechanical abilities.

## NPC persistence

Support:

- Temporary Session NPCs.
- Persistent Campaign NPCs.
- Saving an improvised NPC into Preparation.
- Reusing an existing Campaign NPC.

Never silently promote temporary content into permanent World data.

Preserve identity and relevant history when promoting an improvised NPC.

## NPC conversations

Players should be able to initiate a conversation with an eligible nearby NPC.

Support:

- Prepared dialogue.
- Optional response choices.
- Information and rumors.
- Related handouts.
- Appropriate skill checks.
- G.O.D. intervention.
- Direct G.O.D. roleplay.

Allow the G.O.D. to speak through the selected NPC in existing Session communication.

Clearly identify the speaking NPC.

Preserve appropriate conversation records in Session history and the Campaign Chronicle according to audience permissions.

Private conversations must remain private.

Do not require dialogue trees or prepared responses before an NPC can be used.

## NPC control

The G.O.D. should be able to:

- Select an NPC.
- Reposition it legally.
- Change its visibility.
- Speak through it.
- Edit its permitted information.
- Give or receive authorized items.
- Change its role.
- Introduce it to a Scene.
- Remove it from a Scene.
- Save it for later use.

Support basic deterministic prepared interactions when configured.

Do not implement autonomous AI personalities, elaborate daily routines or independent world simulation.

---

# 7. PASS 7C — MERCHANTS, SHOPS AND COMMERCE

## Architectural ownership

Preserve the established division of responsibility.

Worlds remains responsible for permanent merchant definitions, source inventories, catalog relationships and base pricing.

Campaign Preparation selects and configures relevant appearances.

Tabletop operates active visits, Campaign-specific inventory, local pricing, purchases, sales and receipts.

Do not remove existing supported merchant authoring functionality from Worlds.

Do not confuse in-game commerce with the website's future real-money Store.

## Player shopping

Players must be able to independently visit eligible merchants during free exploration.

Support:

- Approaching a merchant.
- Initiating Trade.
- Browsing authorized merchandise.
- Examining item details.
- Viewing prices.
- Selecting quantities.
- Purchasing items.
- Selling eligible owned items.
- Viewing available currency.
- Receiving transaction confirmation.

Respect merchant-specific restrictions and existing economics.

Do not invent exchange rates, automatic resale percentages, inflation or unsupported pricing mechanics.

## Persistent merchant state

Maintain Campaign-specific:

- Stock quantities.
- Available merchandise.
- Authorized currency balances where applicable.
- Local pricing overrides.
- Purchased and sold items.
- Availability.
- Transaction history.

A completed purchase must remain completed after:

- Closing the merchant interface.
- Leaving the building.
- Changing Scenes.
- Reconnecting.
- Restarting the application.
- Resuming a Session.

Do not automatically replenish merchant stock unless an existing rule or explicit G.O.D. instruction authorizes it.

## Improvised merchants

The G.O.D. must be able to create a merchant directly from active gameplay.

Allow:

- A temporary merchant.
- Converting an existing eligible NPC into a merchant.
- Selecting existing merchandise.
- Setting quantities.
- Setting prices.
- Adjusting availability.
- Saving the merchant for continued Campaign use.

Do not require the G.O.D. to leave the Session and return to Worlds.

## G.O.D. commerce controls

Provide appropriate controls to:

- Adjust prices.
- Adjust stock.
- Add merchandise.
- Remove merchandise.
- Approve or deny transactions.
- Resolve negotiated prices.
- Grant authorized discounts or gifts.
- Suspend merchant availability.
- Correct transaction mistakes through recorded adjustments.

Preserve an appropriate audit history.

## Transaction integrity

All transactions must be server-authoritative and atomic.

Validate current:

- Session access.
- Character ownership.
- Interaction eligibility.
- Merchant availability.
- Distance.
- Inventory capacity.
- Item ownership.
- Stock.
- Currency.
- Price.
- Applicable restrictions.

Two Players attempting to purchase the final available item must never both receive it.

Prevent duplication through:

- Double-clicking.
- Repeated requests.
- Reconnection.
- Stale windows.
- Concurrent requests.
- Multiple browser tabs.
- Interrupted transaction responses.

Preserve existing inventory and commerce integrity protections.

Where an ordinary shopping transaction involves technical contention, resolve it safely through the established commerce service.

Where a genuine simultaneous gameplay contest requires adjudication, preserve the owner's established opposed percentile ruling.

---

# 8. PASS 7D — INTEGRATED MULTIPLAYER EXPLORATION

Bring all Pass 7 systems together into a coherent experience.

## Independent exploration

Players must be able to independently:

- Move around.
- Enter eligible locations.
- Explore separate buildings.
- Speak with NPCs.
- Browse shops.
- Purchase items.
- Examine objects.
- Perform authorized interactions.

One Player opening a shop must not interrupt another Player's conversation.

One Player entering a building must not automatically transport the entire party.

Respect explicit party transitions when initiated by the G.O.D.

## G.O.D. oversight

The G.O.D. must remain able to:

- See participant locations.
- Switch focus between Players.
- Follow a selected Character.
- Inspect active interactions.
- Review pending requests.
- Intervene in conversations.
- Manage merchants.
- Pause and resume gameplay.
- Introduce content immediately.
- Reveal or conceal information.
- Preview an individual Player's authorized perspective.

Maintain the distinction between the G.O.D.'s actual permissions and a Player preview.

## Session and Campaign history

Integrate meaningful gameplay outcomes with existing Session history and Campaign Chronicle systems.

Include appropriate records for:

- Important discoveries.
- Relevant conversations.
- Merchant transactions.
- Item transfers.
- G.O.D. interventions.
- Significant location transitions.
- Relevant skill checks.
- Newly introduced persistent NPCs.

Avoid flooding the Chronicle with meaningless movement updates or every opened interface.

The G.O.D. should be able to review events after a Session to reconstruct the story, identify missed experience awards and prepare the next adventure.

Preserve existing award correction and duplicate-prevention protections.

Do not automatically award experience without authoritative rules or G.O.D. direction.

---

# 9. INTERFACE AND PRESENTATION

Follow the approved Tabletop design guide and master plan Section 24.

Use existing website:

- Theme tokens.
- Typography.
- Navigation.
- Shared controls.
- Card components.
- Workspace behavior.
- Accessibility patterns.

Verify Serrian Tide, Classic and scoped custom theme previews.

Maintain the approved presentation:

- Simple top-down 2D pixel-art maps.
- Clear Character representation.
- Subtle interaction indicators.
- Appropriate lighting.
- Fog of war and discovery boundaries.
- Compact contextual controls.
- Central map visibility.
- Minimal permanent interface clutter.

Interaction panels should open contextually and close easily.

Preserve movable panels, docking and existing workspace preferences.

Avoid unnecessary full-screen overlays.

Do not introduce a separate Tabletop color palette.

Do not redesign unrelated website areas.

---

# 10. REQUIRED END-TO-END PLAYTEST

Create an isolated, disposable demonstration Campaign using real application workflows.

The scenario should include a small town with:

- A tavern.
- A blacksmith.
- At least one additional interior.
- Multiple NPCs.
- A restricted entrance.
- A searchable location.
- A hidden discovery.
- A merchant.
- A container or loot source.

Use one independently authenticated G.O.D. and at least four independently authenticated Players.

Exercise the following journey:

1. The G.O.D. starts a mapped Session.
2. All four Players enter the town.
3. Two Players enter the tavern.
4. One Player visits the blacksmith.
5. One Player explores an alley.
6. The G.O.D. improvises a suspicious stranger.
7. A Player initiates a conversation.
8. The G.O.D. takes over that conversation.
9. Another Player purchases equipment.
10. A Player discovers a hidden entrance through an authorized check or G.O.D. ruling.
11. An unauthorized Player remains unaware of that entrance.
12. The G.O.D. changes interaction control modes.
13. A Player submits an interaction request.
14. The G.O.D. approves or manually resolves it.
15. Two Players attempt to purchase the final available merchant item.
16. One Player disconnects during an interaction.
17. That Player reconnects and recovers safely.
18. The G.O.D. saves an improvised NPC for future use.
19. The application is restarted in the isolated environment.
20. The Session resumes with correct positions, inventory, merchant stock, discoveries, permissions and history.
21. The Session closes.
22. The G.O.D. reviews the Campaign Chronicle and relevant transaction records.

Additionally test:

- A completely improvised Session with no prepared NPCs.
- A prepared adventure where Players ignore the planned route.
- Mapless NPC conversations and merchant access where explicitly enabled by the G.O.D.
- Existing multiplayer participant counts of 2, 5 and 12.
- Permission revocation during an active interaction.
- G.O.D. intervention during a pending purchase.
- Stale interaction requests after Character movement.
- Simultaneous inventory operations.
- Hidden artwork and object authorization.

Use actual browser clients and application services.

Document any scenarios that cannot be completed.

Do not substitute screenshots of fabricated interfaces for working gameplay.

---

# 11. SCOPE EXCLUSIONS

Do not implement the following during this assignment:

- Live combat activation.
- Pass 8 or later combat functionality.
- New Initiative mechanics.
- AI integration.
- Autonomous campaign generation.
- Autonomous unnamed NPC simulation.
- Mandatory quest systems.
- Real-money transactions.
- Website Store functionality.
- Subscription or billing systems.
- New voice infrastructure.
- Audio recording.
- Complete Atlas redesigns.
- Unrelated character system redesigns.

Preserve the existing isolated combat simulator and all confirmed combat decisions.

Design interaction services so later combat integration can use them without requiring a second implementation.

Continue enforcing retired combat route protections.

---

# 12. PERSISTENT PROGRESS AND CONTEXT MANAGEMENT

Maintain a permanent Pass 7 implementation checklist within the existing Tabletop rebuild documentation.

Track separately:

- Pass 7A — Environmental interactions.
- Pass 7B — NPCs and improvisation.
- Pass 7C — Merchants and commerce.
- Pass 7D — Integrated multiplayer exploration.

For each phase record:

- Requirements.
- Architectural decisions.
- Dependencies.
- Completed functionality.
- Relevant files and migrations.
- Actual tests performed.
- Results.
- Known limitations.
- Remaining tasks.
- Next execution step.

Update STATUS.md at meaningful checkpoints.

After any context compaction or interruption, reread the permanent progress documentation and resume from the actual verified checkpoint.

Do not restart completed work.

Do not repeatedly ask the owner questions already answered by the master plan, decision records or this assignment.

Use established project principles for minor implementation choices.

When a genuine unresolved gameplay decision arises, document it with a concrete example and continue independent authorized work.

---

# 13. DATA PRESERVATION AND MIGRATIONS

Preserve all existing:

- Accounts.
- Characters.
- Worlds.
- Campaigns.
- Published maps.
- Artwork.
- Inventories.
- Merchants.
- Sessions.
- Chronicle entries.
- Ownership and permission records.

Any required migration must integrate with the established guided database update system.

Use the latest qualified migration ledger from the preceding assignment.

Preserve historical migration files and checksums.

Verify:

- Upgrade from the preceding qualified release.
- Populated database migration.
- Backup and recovery.
- Interrupted migration recovery.
- Transaction rollback.
- Repeat execution without duplicate changes.
- Existing authentication preservation.
- Artwork preservation.
- Campaign and character data preservation.

The normal serrian-update command must continue handling reviewed migrations through the established approval workflow.

Do not require manual SQL execution for ordinary upgrades.

Do not modify shared DEV or Production.

Use disposable environments for destructive and recovery testing.

---

# 14. VERIFICATION AND RELEASE

Complete the established repository verification requirements, including applicable:

- Type checking.
- Unit testing.
- Focused regressions.
- Authorization testing.
- Database testing.
- Concurrency testing.
- Browser testing.
- Optimized production builds.
- Multiplayer recovery testing.
- Theme verification.
- Atlas integration regression testing.
- Combat isolation regression testing.
- Guided updater rehearsals.
- Disaster recovery.
- GitHub validation.
- Ubuntu integration.
- Signed image publication.
- Independent image verification.
- Installed updater qualification.

Maintain a reviewable screenshot gallery covering actual G.O.D. and Player workflows.

Use separate, meaningful implementation checkpoints.

Avoid unnecessarily repeating expensive full release qualification after every minor internal checkpoint when repository requirements permit consolidated qualification.

Do not weaken any mandatory release checks.

Push completed work through the established repository workflow.

Do not deploy to shared DEV or Production.

Do not declare deployment complete based solely on successful publication.

---

# 15. FINAL COMPLETION REPORT

Provide a concise owner-facing completion report containing:

1. Pass 7A through 7D completion status.
2. What the G.O.D. can actually do.
3. What Players can actually do.
4. What remains incomplete.
5. Exact commit hashes.
6. Database migration requirements.
7. Actual verification results.
8. Multiplayer measurements and limitations.
9. Screenshot gallery and walkthrough locations.
10. Known defects and unresolved decisions.
11. Signed release and updater qualification.
12. Recommended owner playtest journey.
13. Readiness assessment for Pass 8.

Clearly distinguish implemented, tested, deferred and blocked functionality.

Leave the permanent repository roadmap and STATUS.md current.

Stop before beginning Pass 8.

The success criterion for Pass 7 is that a G.O.D. can open a map, invite Players and run an enjoyable improvised multiplayer exploration Session with working NPCs, merchants and environmental interactions.

Players must be able to make independent decisions while the G.O.D. retains complete authority over the experience.

Proceed when the preceding authorized assignment is complete and verified.