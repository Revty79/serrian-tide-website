# SERRIAN TIDE — MAJOR PASS 5 SUPPLEMENT
## Project Earth: Native Atlas Worldbuilding, Practical Usability and Defect Correction

This supplement is part of the existing Major Pass 5 assignment.

Major Pass 5 must not be declared complete until this practical worldbuilding exercise and its associated defect corrections have been completed and qualified.

Major Pass 6 remains explicitly on hold pending separate owner acceptance and authorization.

---

# 1. Purpose

The owner has been using Atlas personally and discovering usability problems, incomplete workflows and construction difficulties.

Correcting these issues individually through owner-directed feedback is inefficient.

The purpose of this assignment is for the development agent to become an actual Atlas worldbuilder, use the program extensively, discover problems independently and correct them.

This is not merely another automated test suite.

Build a recognizable, interconnected representation of Earth using the actual Atlas application.

The resulting World will become a reusable owner-review environment and a potential source of test maps for future Convergence integration.

## 1.1 Scope of geographic accuracy

Earth does not need to be scientifically perfect.

Prioritize:

- Recognizable geography.
- Appropriate map scale.
- Believable terrain.
- Meaningful regional boundaries.
- Connected locations.
- Usable authoring workflows.
- Attractive cartographic presentation.
- Practical local gameplay environments.

Do not recreate the retired scientific Earth terrain system.

Do not implement planetary physics, scientific hydrology, high-resolution global elevation simulations or extensive geographic processing infrastructure.

This is a practical pixel-art worldbuilding and application-validation exercise.

---

# 2. Mandatory authoring method

Construct the World using the actual Atlas and Worlds authoring capabilities.

Exercise the same visible tools available to ordinary creators.

Use actual browser interaction wherever applicable.

You may automate normal pointer, keyboard and file-selection interactions through the browser, but the resulting actions must exercise the real user-facing application and its established authorization, validation, persistence and recovery paths.

Do not:

- Directly insert finished maps into PostgreSQL.
- Bypass ordinary authoring controls.
- Write completed map documents directly into storage.
- Generate the entire World externally and inject it into Atlas.
- Use privileged developer-only shortcuts as substitutes for usable authoring workflows.
- Treat direct API success as sufficient evidence of native usability.
- Conceal missing functionality through test-specific fixtures.

Normal infrastructure preparation and disposable database setup remain permitted.

External geographic reference material may guide authoring.

If normal creators have an established import tool suitable for a particular operation, exercise that tool through its actual interface. Imported content must not substitute for meaningful use of the native drawing and editing tools.

---

# 3. Development and environment boundaries

Continue exclusively on main in:

`Revty79/serrian-tide-website`

Preserve the existing Major Pass 5 assignment, artwork supplement and permanent usability requirements.

Use a dedicated authorized development or independently owned persistent authoring environment.

Do not modify Production.

Do not overwrite, restore or delete any existing owner-created Worlds.

Do not reuse or revive the retired Project Earth terrain implementation.

Do not modify a shared development database or restart shared services without appropriate authorization.

The authored Earth content must survive the qualification process.

Do not leave the only usable copy inside a disposable test database that will be deleted.

Preserve it through an established, independently verified recovery or supported portable-content workflow, and document how the owner can safely access it.

If moving the authored content into the owner's environment requires additional authorization, retain the complete recoverable content and provide the exact supported transfer procedure.

Do not introduce an uncontrolled database import or restore procedure merely to deliver this World.

---

# 4. Practical authoring rules

Throughout this assignment, behave as an ordinary creator attempting to build a useful World.

For every significant authoring workflow, evaluate:

- Can the tool be found easily?
- Is its purpose understandable?
- Are its controls clearly labeled?
- Does it behave as expected?
- Is the required information reasonable?
- Is its output visually appropriate?
- Does it require unnecessary repetitive actions?
- Does it preserve existing work?
- Can mistakes be corrected?
- Does it remain responsive?
- Is there clear save and recovery feedback?
- Does the result survive closing and reopening the application?

Whenever an in-scope defect is discovered:

1. Record the problem and its reproduction.
2. Determine the underlying cause.
3. Correct the actual application.
4. Add appropriate regression coverage.
5. Repeat the original authoring action using the corrected interface.
6. Confirm existing authored content remains intact.
7. Continue building the World.

Do not simply document major usability defects for the owner to rediscover later.

Do not redesign unrelated sections of Serrian Tide.

---

# E1 — Planet Earth

Create a new World representing contemporary Earth for practical Atlas validation.

Give it a clearly identifiable name and description.

Create an appropriate planetary map using the existing World and Atlas workflows.

Represent:

- Major continental landmasses.
- Oceans.
- Major islands and island groups.
- Broad polar environments.
- Recognizable major geographic features.
- Approximate major mountain systems.
- Broad terrain and vegetation patterns.
- Major inland bodies of water where appropriate.

Use meaningful cartographic presentation.

The planetary map should resemble Earth rather than a collection of enlarged tactical tiles.

Verify:

- Appropriate planetary scale.
- Grid-free geographic presentation by default.
- Terrain and water continuity.
- Geographic boundary tools.
- Coastline construction.
- Large-area painting and filling.
- Object and terrain placement.
- Layer management.
- Appropriate labels.
- Overview rendering.
- Zoom and navigation.
- Saving and reopening.
- Practical large-map performance.

The planetary representation does not need exhaustive small-island or coastline detail.

---

# E2 — Continental Construction

Create connected continental maps for:

- North America.
- South America.
- Europe.
- Africa.
- Asia.
- Australia/Oceania.
- Antarctica.

Use the existing map hierarchy.

Represent recognizable continental geography, major terrain features and meaningful water bodies at an appropriate illustrative scale.

Do not attempt to fully author every country, province or settlement on every continent.

North America receives the greatest detail because the practical construction exercise continues into the United States.

Verify that users can intuitively navigate from the planetary overview into the appropriate continental map and return.

Evaluate whether geographic boundaries, labels, terrain, artwork and zoom behavior remain appropriate when changing scale.

---

# E3 — United States

Create a recognizable United States map connected to North America.

Use appropriate geographic scale and regional organization.

Represent all 50 states as identifiable regions, including Alaska and Hawaii through appropriate connected geographic representations.

Where a single contiguous view would be misleading, use clearly identified separate maps or inset-style representations supported by the existing architecture.

Represent Washington, D.C., appropriately without incorrectly treating it as a state.

Include representative:

- State boundaries.
- Major mountain systems.
- Major rivers and lakes.
- Coastlines.
- Deserts.
- Forested regions.
- Major transportation corridors.
- Representative major settlements.

Do not attempt to create every city or roadway in the country.

Verify the actual regional construction and management workflow.

Pay particular attention to:

- Creating and naming regions.
- Editing boundaries.
- Selecting adjacent regions.
- Preventing unintended overlap.
- Label readability.
- Region association with existing World records.
- Navigating into a more detailed map.
- Reusing terrain and geographic tools.
- Preserving intentional manual edits.

---

# E4 — Utah

Create a connected Utah map.

Represent all 29 Utah counties as identifiable regions.

Include recognizable representative geography, including:

- Great Salt Lake.
- Utah Lake.
- Major mountain ranges.
- Western desert environments.
- Eastern plateau and mountain environments.
- Representative rivers and reservoirs.
- Major transportation corridors.
- Representative cities and towns.

Do not attempt exhaustive surveying accuracy.

Use the Utah construction exercise to thoroughly evaluate regional boundary creation, editing, naming and navigation.

County construction should reveal whether the existing tools remain convenient when building a substantial number of adjacent regions.

Correct unnecessary repetitive operations, confusing selections and poor boundary-editing behavior.

Do not create a special Utah-only authoring tool.

All corrections must benefit ordinary Atlas creators.

---

# E5 — Sevier County

Create a more detailed connected map representing Sevier County, Utah.

Include representative:

- County boundaries.
- Mountains and valleys.
- The Sevier River.
- Agricultural areas.
- Forested and desert terrain.
- Major highways.
- Local transportation connections.
- Representative settlements.

Include recognizable settlements such as:

- Richfield.
- Salina.
- Monroe.
- Central Valley.
- Other appropriate nearby locations as useful.

Richfield and Salina will receive detailed settlement maps.

Use this stage to test the transition from broad political and geographic regions into more detailed regional construction.

Verify:

- Region and location associations.
- Road and river networks.
- Bridges and crossings.
- Settlement placement.
- Geographic artwork.
- Layered environmental details.
- Map connections.
- Navigation between geographic scales.

---

# E6 — Richfield and Salina

Create detailed, recognizable settlement maps inspired by Richfield and Salina.

These do not need to reproduce every real building, address or property.

Use recognizable general layouts and geographic reference material while constructing representative playable environments.

Include:

- Main roads and intersections.
- Residential areas.
- Commercial areas.
- Representative civic structures.
- Public gathering areas.
- Parking and transportation infrastructure.
- Trees and landscaping.
- Utility infrastructure.
- Appropriate surrounding terrain.

Construct at least several meaningful streets and buildings in each settlement.

Do not simply scatter building sprites randomly across an empty map.

Exercise the actual settlement construction tools.

Evaluate:

- Roads and connected intersections.
- Buildings and logical footprints.
- Object placement.
- Rotation and mirroring.
- Copy and paste.
- Grouped arrangements.
- Reusable construction kits.
- Layer management.
- Artwork searching and discovery.
- Construction across multiple artwork collections.
- Local-scale calibration.
- Selection and editing precision.

Where artwork is missing, distinguish between:

- A necessary construction component.
- Missing aesthetic variety.
- Missing application functionality.

Correct essential construction gaps.

Record nonessential artwork expansion opportunities for the owner's parallel artwork-production project.

---

# E7 — Building Interiors and Multiple Floors

Within the authored settlements, create several usable connected building interiors.

Representative environments should include:

- A residence.
- A shop or commercial building.
- A restaurant or tavern-like gathering location.
- A public or civic building.
- A multi-floor structure.
- An appropriate basement or lower level.

Create believable interior layouts.

Include appropriate:

- Exterior walls.
- Interior walls.
- Rooms.
- Doors.
- Windows.
- Hallways.
- Stairs.
- Furnishings.
- Utility spaces.
- Entrances and exits.

Connect building exteriors to their corresponding interiors.

Connect appropriate floors through explicit saved transitions.

Use the actual floor-plan construction and artwork workflows.

Verify that interior construction is understandable without reading internal developer documentation.

Pay particular attention to:

- Wall placement.
- Room construction.
- Grid visibility.
- Logical dimensions.
- Door and opening placement.
- Floor navigation.
- Object alignment.
- Furniture selection.
- Reusable arrangements.
- Undo and redo.
- Saving and reopening.
- Protection of previously completed rooms.

Detailed tactical environments must preserve the established three-by-three-foot logical cell calibration.

Do not substitute a generic five-foot tabletop grid.

---

# E8 — Underground and Connected Environments

Create representative underground environments associated with the authored settlements and surrounding region.

Include:

- A fictionalized utility or sewer network.
- A connected underground maintenance area.
- A basement connection.
- A cave or fictionalized underground exploration environment.
- Multiple connected entrances.
- Appropriate hidden or G.O.D.-only features.

Do not attempt to reproduce sensitive or nonpublic real-world underground infrastructure.

These environments are fictional gameplay construction examples.

Use the established underground, interior and transition systems.

Verify:

- Underground terrain.
- Walls and passages.
- Pipe networks.
- Junctions.
- Doors and barriers.
- Secret doors and passages.
- Changes between levels.
- Public and restricted map information.
- Explicit entrance destinations.
- Correct return connections.

Demonstrate that a creator can navigate from a settlement surface into a building, through a basement and into an underground environment, where appropriate.

Preserve stable map identities and authorized visibility.

---

# E9 — Final Connected World Review

Conduct a complete native walkthrough of the authored Earth environment.

Demonstrate navigation through the hierarchy:

Earth
→ North America
→ United States
→ Utah
→ Sevier County
→ Richfield or Salina
→ Building exterior
→ Building interior
→ Additional floor
→ Connected underground environment

Verify appropriate return navigation throughout.

Exercise:

- Map creation.
- Map switching.
- Map-family selection.
- Geographic region creation.
- Terrain painting.
- Artwork selection.
- Global artwork search.
- Layer management.
- Full-screen panel behavior.
- Geographic navigation.
- Detailed construction.
- Floor connections.
- Entrances.
- Mechanical environment properties.
- Historical appearances.
- Save history.
- Revision restoration.
- Named checkpoints.
- Export and printing.
- Private artwork protection.
- Appropriate collaboration workflows.

Do not merely create the maps and inspect their database records.

Reopen the actual rendered maps and review their appearance and usability.

---

# 5. Permanent usability improvements

The owner's recent feedback is especially important.

Atlas must feel like an integrated part of Serrian Tide.

Throughout this assignment:

- Use consistent website styling.
- Use human-readable terminology.
- Provide contextual question-mark help.
- Make ordinary operations easy to discover.
- Make artwork easy to find.
- Keep frequently used tools conveniently accessible.
- Use appropriate panel widths.
- Preserve independent panel visibility.
- Keep the canvas accessible.
- Clearly communicate the active tool.
- Clearly identify the active layer.
- Explain destructive or significant actions.
- Preserve recoverable drafts.
- Clearly communicate save status.
- Avoid unnecessary technical terminology.
- Avoid unexplained disabled controls.

Review the overall workflow rather than correcting only isolated controls.

If a creator repeatedly struggles to accomplish a reasonable task, investigate whether the interface is fundamentally organized incorrectly.

Provide sensible defaults appropriate to the selected map family.

Do not require users to manually configure technical details that the application can safely determine.

---

# 6. Artwork discovery and completeness

Reconcile the actual selectable artwork library against its documented inventory.

Clearly distinguish:

- Directly selectable built-in artwork.
- Historical compatibility artwork.
- Optional importable collections.
- Private creator artwork.
- Shared authorized artwork.
- Construction kits and templates.

During Earth construction, use global artwork search and ordinary collection browsing extensively.

Identify missing essential components.

Where necessary, add a modest number of original compatible artwork components that complete an otherwise unusable construction workflow.

Do not attempt to produce an exhaustive Earth-specific artwork library.

The owner and planning assistant will continue producing additional artwork independently.

Preserve all original masters, spritesheets, portable package metadata, stable identifiers and applicable licensing records.

Project-owned artwork must remain reusable in future Serrian Tide products.

Do not appropriate private user artwork or artwork without suitable reuse rights.

---

# 7. Geographic source references

Use appropriate public geographic references.

Prefer reliable and suitably licensed sources, such as applicable government geographic information and appropriately licensed mapping datasets.

Record source attribution and applicable reuse restrictions.

Use geographic references to guide actual Atlas authoring.

Do not indiscriminately copy proprietary map artwork, commercial satellite imagery or restricted geographic datasets into Serrian Tide.

Avoid implying that the finished Earth World is a navigation-grade or scientifically accurate geographic product.

---

# 8. Practical defect register

Maintain a structured register of defects discovered through actual worldbuilding.

For each meaningful defect, record:

- Authoring stage.
- Intended creator action.
- Observed behavior.
- Expected behavior.
- Severity.
- Root cause.
- Correction.
- Relevant commit.
- Regression evidence.
- Successful native retry.
- Remaining limitations.

Categorize findings as:

1. Functional defects.
2. Usability defects.
3. Performance defects.
4. Essential artwork gaps.
5. Data integrity or authorization defects.
6. Nonessential enhancement opportunities.

Resolve significant in-scope functional, usability, performance and security defects.

Preserve nonessential enhancement opportunities in a clearly identified backlog.

Do not continually expand the launch scope.

---

# 9. Performance and persistence

Evaluate Atlas under the sustained workload of actually constructing Earth and its connected locations.

Test:

- Long authoring sessions.
- Repeated map switching.
- Large-map navigation.
- Artwork library browsing.
- Repeated terrain and object editing.
- Multiple complex layers.
- Geographic boundary editing.
- Repeated connected-map creation.
- Frequent saving.
- Undo and redo.
- Closing and reopening maps.
- Browser reload.
- Interrupted save recovery.
- Application restart where safely authorized.
- Independent backup and restoration.

Preserve the existing performance and memory safeguards.

Do not weaken accepted performance thresholds.

Record actual measured behavior and distinguish meaningful populated maps from empty-capacity demonstrations.

Correct resource leaks, unnecessary full-map transfers, unbounded caches and other significant defects discovered through sustained use.

---

# 10. Preserve and deliver the authored Earth World

The completed World must be available for meaningful owner review.

Retain:

- The complete authored World.
- All connected map identities.
- All authored appearances.
- Exact saved revisions.
- Geographic and structural associations.
- Artwork references.
- Applicable construction kits.
- Map relationships and transitions.
- Necessary authorized dependencies.

Provide a complete map inventory and hierarchy.

Provide representative rendered screenshots from each construction stage.

Create and independently verify an appropriate recovery point or supported portable delivery.

Do not claim that a collection of screenshots constitutes delivery of the authored World.

Do not require the owner to reconstruct the completed work manually.

Do not automatically mark the World as public or System Canon.

Publication and canon designation remain separate owner decisions.

---

# 11. Final Major Pass 5 qualification

After completing the Earth construction exercise and correcting discovered defects, repeat the appropriate Major Pass 5 qualification.

Require the complete exact-source:

- Normal CI.
- Environment disaster recovery.
- Ubuntu deployment regression.
- Actual-image Atlas browser tests.
- Artwork ownership and upload tests.
- Large-map performance tests.
- Native usability regressions.
- Signed prebuilt publication.
- Installed guided-updater acceptance.
- Independent OCI provenance.
- Actual updater eligibility.

Preserve earlier qualified releases and failed-test evidence.

Do not bypass checks or weaken safeguards to achieve qualification.

Any additional migrations must follow the established immutable migration, paired recovery and guided-update architecture.

---

# 12. Completion report

Provide a consolidated Major Pass 5 completion report including:

- Earth construction results for E1–E9.
- Actual World identity.
- Complete map hierarchy and inventory.
- Geographic reference sources.
- Representative screenshots.
- Authoring methods used.
- Native workflows exercised.
- Defects discovered.
- Defects corrected.
- Usability improvements.
- Essential artwork additions.
- Remaining artwork opportunities.
- Performance measurements.
- Save, reopen and recovery results.
- Independent backup and restoration results.
- Safe owner access or transfer instructions.
- Final exact source commit.
- Database migration requirements.
- Hosted qualification results.
- Signed immutable image digest.
- Updater eligibility.
- Owner deployment instructions.
- Known limitations.
- Decisions made without explicit owner guidance.
- Remaining owner acceptance requirements.

Be candid about incomplete geographic detail and application limitations.

The goal is a genuinely usable Atlas application, not an inflated declaration of completion.

---

# 13. Autonomous execution and scope control

The owner authorizes autonomous execution of this complete supplement.

Use professional judgment on routine:

- Geographic approximation.
- Map sizes.
- Artistic presentation.
- Layer organization.
- Authoring approaches.
- Interface corrections.
- Essential artwork.
- Regression tests.
- Performance optimization.

Do not stop for routine owner questions.

When a significant application problem is discovered, fix it and continue authoring.

Do not use ordinary Worldbuilding difficulties as a reason to stop and return control to the owner unnecessarily.

Do not assume authorization for Production changes, irreversible data loss, financial commitments, major security changes or destructive shared-environment operations.

Preserve all existing owner data.

This is a bounded Project Earth validation exercise within Major Pass 5.

It is not authorization to recreate every location on Earth, develop new scientific simulation systems or begin extensive official content production.

Major Pass 6 remains closed.

Stop after complete qualification and delivery of the authored World for independent owner review.