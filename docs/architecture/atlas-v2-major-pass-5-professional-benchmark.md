# SERRIAN TIDE — MAJOR PASS 5
## Mandatory Professional Mapmaker Benchmark, Comprehensive Usability Refinement and Final Completion Assignment

This is a mandatory continuation of the existing Major Pass 5 assignment and all previously authorized supplements.

It does not replace, cancel or reduce any outstanding requirements.

The owner is concerned that Atlas, while technically functional in many areas, continues to exhibit construction, rendering, usability and workflow problems that established mapmaking applications have already solved.

The owner should not have to discover each individual problem, provide repeated corrections or continually instruct the development agent to resume unfinished work.

Your responsibility is to independently investigate, improve, use, test and finish the entire application within the agreed Major Pass 5 scope.

---

# 1. Professional mapmaker research

Conduct a substantive investigation of established map editors, their documented capabilities, their user interfaces and their practical construction workflows.

Research appropriate applications, including:

- RPG Maker MZ and MV.
- Tiled Map Editor.
- LDtk.
- Dungeondraft.
- Wonderdraft.
- Inkarnate.
- Dungeon Scrawl.
- Campaign Cartographer.
- Godot's 2D TileMap and terrain-authoring tools.
- Other relevant established 2D mapmaking applications identified during research.

Use official documentation, tutorials, demonstrations, technical references and representative user workflows.

Where useful and legally available, inspect open-source implementations.

Do not limit this research to screenshots or marketing descriptions.

Understand how ordinary creators actually accomplish tasks in these applications.

Do not copy proprietary source code, protected artwork or distinctive proprietary interfaces.

Use established technical principles and usability conventions to improve Serrian Tide's original implementation.

---

# 2. Establish a professional comparison standard

Create a comprehensive comparison matrix covering Atlas and relevant established mapmakers.

For every applicable capability, determine:

- What an ordinary creator is trying to accomplish.
- How established editors accomplish it.
- How Atlas currently accomplishes it.
- Whether Atlas is equally intuitive and effective.
- Whether Atlas requires unnecessary additional steps.
- Whether Atlas produces comparable visual results.
- Whether the current implementation contains architectural weaknesses.
- What correction is necessary.

Do not assume that an existing Atlas feature is satisfactory merely because it is present or has passing tests.

Do not interpret professional parity as requiring every feature from every competing application.

The requirement is professional-quality implementation of our existing agreed capabilities and the foundational operations necessary to use them effectively.

---

# 3. Comprehensive architectural review

Audit the actual Atlas architecture, not merely its visible interface.

Review:

- Phaser rendering.
- Terrain composition.
- Object composition.
- Transparency.
- Artwork sampling.
- Tile alignment.
- Logical footprints.
- Placement anchors.
- Structural geometry.
- Connected wall rendering.
- Automatic tile selection.
- Terrain transitions.
- Layer composition.
- Map scaling.
- Level-of-detail rendering.
- Sparse map storage.
- Viewport loading.
- Undo and redo.
- Autosave and recovery.
- Selection and editing.
- Map relationships.
- World record associations.
- Artwork imports and versioning.
- Permission enforcement.

Determine whether recurring defects originate from shared architectural problems.

Where necessary, refactor the affected underlying implementation rather than continually applying isolated cosmetic patches.

Preserve the accepted 2D Phaser architecture and existing authored data.

Do not introduce another competing rendering engine or unnecessarily rebuild the entire application.

---

# 4. Terrain construction and rendering

Benchmark Atlas terrain tools against established geographic and tile-based mapmakers.

Verify and improve:

- Continuous terrain coverage.
- Seamless textures.
- Terrain edge transitions.
- Neighbor-aware tile selection.
- Appropriate corner pieces.
- Deterministic artwork variation.
- Coastlines.
- Beaches.
- Water boundaries.
- Forest construction.
- Mountain ranges.
- Hills and foothills.
- Deserts.
- Wetlands.
- Rivers.
- Lakes.
- Cliffs.
- Plateaus.
- Snow and ice.
- Agricultural areas.
- Roads and pathways.

Creators must be able to construct substantial environments without individually placing thousands of decorative objects.

Terrain should look like a coherent environment, not disconnected colored polygons or obvious repetitive squares.

Preserve illustrated, simplified and political map presentations where appropriate.

Political regions must remain independent from underlying geographic terrain.

Review visual quality at planetary, continental, regional and local scales.

Do not sacrifice meaningful terrain appearance merely because the creator zooms out.

Preserve existing performance safeguards.

---

# 5. Professional building and interior construction

Study how established editors handle building construction, particularly RPG Maker, Dungeondraft, Dungeon Scrawl and other appropriate interior mapmakers.

Atlas must provide coherent and intuitive structural construction.

## Walls

Verify:

- Continuous straight walls.
- Connected corners.
- T-junctions.
- Cross-junctions.
- Interior partitions.
- Exterior perimeters.
- Closed room outlines.
- Appropriate wall thickness.
- Consistent visual alignment.
- Correct wall appearance when changing orientation.
- Correct connections after editing or deleting wall sections.

Walls must not leave unexplained visual gaps.

Creators must not have to manually position individual corner pieces merely to construct an ordinary room.

## Floors

Verify:

- Continuous floor coverage.
- Floor placement inside enclosed structures.
- Different flooring materials in adjacent rooms.
- Correct transitions between materials.
- Flooring beneath furniture.
- Flooring beneath doors and stairs.
- Irregular floor plans.
- Editing and replacing flooring without destroying structural content.

A finished furnished room must not contain unintended black or empty cells.

## Doors and windows

Verify:

- Proper integration with walls.
- Appropriate alignment.
- Correct orientation.
- Suitable structural openings.
- Consistent appearance at different zoom levels.
- Appropriate open and closed representations where supported.
- Correct mechanical barrier metadata.
- Preservation of existing entrance relationships.

Doors and windows must behave like parts of a structure rather than unrelated floating objects.

## Furnishings and objects

Verify:

- Transparent artwork composition.
- Ground and floor preservation beneath objects.
- Appropriate relative dimensions.
- Placement anchors.
- Rotation.
- Mirroring.
- Logical footprints.
- Selection and movement.
- Visual overlap.
- Layer ordering.
- Object removal without damaging underlying terrain.

Investigate all unintended black backgrounds, missing floors, gaps and inappropriate opaque rectangles.

Distinguish defective source artwork from defective rendering or placement behavior.

Correct project-owned artwork where necessary.

## Multiple floors

Verify:

- Ground floors.
- Upper floors.
- Basements.
- Independent floor editing.
- Useful floor alignment references.
- Stair placement.
- Connected entrances.
- Navigation between levels.
- Preservation of independent saved revisions.

The entire building construction process should be understandable and convenient for an ordinary creator.

---

# 6. Settlement and infrastructure construction

Benchmark settlement-building workflows against appropriate established map editors.

Verify:

- Street construction.
- Road curves.
- Intersections.
- Sidewalks.
- Parking areas.
- Bridges.
- Fences.
- Building placement.
- Residential areas.
- Commercial areas.
- Public spaces.
- Landscaping.
- Utility networks.
- Appropriate terrain beneath structures.

Connected networks must automatically use appropriate visual connections where the artwork supports them.

Avoid requiring excessive manual correction of individual segments.

Verify that objects, roads, buildings, terrain and landscaping use believable relative proportions.

Construct actual recognizable settlements rather than isolated demonstration objects.

---

# 7. Underground and mobile construction

Apply the same professional standards to:

- Dungeons.
- Caves.
- Mines.
- Sewers.
- Utility tunnels.
- Maintenance chambers.
- Underground levels.
- Trains.
- Ships.
- Spacecraft.
- Space stations.
- Supported vehicles.

Verify connected walls, passages, flooring, networks, entrances, decks, furnishings and appropriate environmental artwork.

Mobile construction must support meaningful connected interiors and levels.

Do not satisfy vehicle construction requirements merely by placing exterior vehicle sprites.

Preserve existing mobile structure relationships and supported relocation behavior.

Do not introduce vehicle physics or gameplay execution.

---

# 8. Artwork library and construction compatibility

Review the artwork management experience against established asset-based editors.

Creators must be able to find appropriate artwork without already knowing its exact filename or collection.

Improve applicable:

- Thumbnail browsing.
- Global searching.
- Categories.
- Subcategories.
- Artwork collections.
- Genre filters.
- Map-family filters.
- Recently used artwork.
- Selected artwork previews.
- Construction kit discovery.
- Custom artwork imports.
- Artwork management.
- Clear ownership and usage information.

Ensure directly available artwork counts accurately reflect what creators can actually select.

Distinguish historical compatibility assets, optional packages and currently selectable collections.

Review artwork metadata, including:

- Terrain classification.
- Object classification.
- Transparency.
- Logical footprint.
- Placement anchor.
- Rotation compatibility.
- Neighbor-aware connections.
- Transition variants.
- Appropriate visual scale.

Where artwork has appropriate metadata, use it to provide intelligent placement defaults.

Do not require users to manually configure obvious technical properties every time they place an object.

Preserve the creator-owned, private-by-default artwork permission system.

Viewing artwork in a map must not automatically grant permission to reuse or export its source assets.

Add essential original artwork where missing components prevent ordinary construction.

Do not expand this into exhaustive commercial artwork production.

Maintain the complete artwork inventory and documented production standards so the owner can continue producing compatible assets independently.

---

# 9. Complete interface organization and usability review

Study the organization of established professional mapmaking applications.

Atlas must feel like a mature, integrated part of Serrian Tide.

Review the entire interface from the perspective of someone who has never used Atlas before.

## Workspace organization

Evaluate:

- Main navigation.
- Map selection.
- Map creation.
- Drawing tools.
- Artwork panels.
- Layer controls.
- Properties panels.
- Selection information.
- Map relationships.
- Floor controls.
- Save status.
- Undo and redo.
- Historical appearances.
- Export and printing.
- Full-screen controls.

Place controls where creators naturally expect to find them.

Group related actions.

Avoid scattered, duplicated or unnecessarily nested controls.

Use the established Serrian Tide visual style.

## Context-sensitive tools

Present relevant tools based on the current map family, selected object or active construction task.

A worldbuilder working on continents does not need every specialized interior tool displayed simultaneously.

A creator furnishing a house should have convenient access to walls, floors, doors, windows and furniture.

Advanced capabilities must remain accessible without overwhelming ordinary workflows.

## Intelligent defaults

Where safe and predictable, automatically determine appropriate:

- Tool selection.
- Placement behavior.
- Layer suggestions.
- Artwork scale.
- Grid visibility.
- Map presentation.
- Structural orientation.
- Environmental artwork classification.
- Map-family settings.

Preserve meaningful creator control and manual overrides.

Do not silently perform destructive actions.

## Contextual help

Provide concise clickable question-mark explanations beside unfamiliar or significant features.

Explain:

- What the feature does.
- When to use it.
- How to use it.
- Important restrictions.
- How to correct mistakes.

Use ordinary language.

Do not expose internal implementation terminology unnecessarily.

## Editing feedback

Always make it understandable:

- Which tool is active.
- Which layer is active.
- Which artwork is selected.
- What area or object is selected.
- What an operation will change.
- Whether an operation is still processing.
- Whether a map is saved.
- Whether a conflict exists.
- Whether an action was refused and why.

Preview significant editing operations when appropriate.

## Full-screen workspace

Ensure independently collapsible panels remain useful at practical widths.

Verify that:

- Artwork thumbnails are easy to inspect.
- Layer controls are conveniently available.
- Property fields remain readable.
- Closing a panel returns usable space to the canvas.
- Panels scroll independently where appropriate.
- Controls do not cover necessary actions.
- Canvas manipulation does not unintentionally scroll the page.

Support appropriate desktop and smaller-screen layouts.

---

# 10. Map relationships and World integration

Benchmark navigation and organization against established worldbuilding and map-management workflows.

Exercise the complete existing map hierarchy and relationship architecture.

Verify intuitive creation and navigation between:

- Galaxies.
- Star systems.
- Planets.
- Continents.
- Countries.
- Regions.
- Counties.
- Settlements.
- Buildings.
- Interiors.
- Floors.
- Underground environments.
- Vehicles and decks.

Creators must be able to associate existing World records with appropriate map locations.

Support clear navigation from World records into Atlas and from Atlas into associated World information wherever intended.

Review the actual Worlds application and database schema.

Inventory every existing applicable section, content family, authoring field and association workflow.

Exercise them through meaningful native authoring tasks.

Do not invent duplicate records or competing systems merely to simplify implementation.

Verify one-way and two-way entrances, multiple entrances, exact destinations, return navigation and appropriate circular travel routes.

Preserve stable identities, independent Campaign continuities and historical appearance relationships.

---

# 11. Complete Project Earth practical validation

Recover and complete all previously authorized Project Earth construction.

Do not assume that the interrupted authoring session completed its assignment.

Inventory actual saved content before continuing.

Preserve the existing World and all recoverable work.

Complete outstanding representative construction involving:

- Milky Way.
- Solar System.
- Earth.
- Continental maps.
- United States.
- State regions.
- Utah.
- All 29 Utah counties.
- Sevier County.
- Richfield.
- Salina.
- Detailed settlement environments.
- Residential buildings.
- Commercial buildings.
- Public buildings.
- Furnished interiors.
- Multiple floors.
- Basements.
- Underground environments.
- Mobile structures.
- Tactical environments.
- Historical appearances.
- Associated Worlds records.

Use appropriate illustrative geographic accuracy.

Do not revive the retired scientific Earth terrain architecture.

Use fictionalized representative interiors and underground infrastructure where appropriate.

The resulting environments must be persistent and available to the owner.

---

# 12. Mandatory native construction exercises

Do not rely exclusively on existing automated tests.

Become an actual Atlas creator.

Using the visible website interface, construct and review complete representative environments.

At minimum, exercise the previously assigned residential, commercial, public, underground, mobile, geographic and celestial examples.

Residential examples must include recognizable furnished homes with appropriate kitchens, bedrooms, bathrooms and living areas.

Include buildings with multiple floors and basements.

Commercial examples must have meaningful internal layouts appropriate to their purpose.

Underground examples must contain coherent passages, chambers and connected infrastructure.

Vehicle examples must include functional authored interiors and attached levels.

Every example must demonstrate appropriate construction tools, artwork, map relationships and associated records.

Automating ordinary browser pointer and keyboard interaction is acceptable.

Directly writing finished map documents or database records is not an acceptable substitute for exercising the native authoring workflow.

---

# 13. Iterative self-directed defect correction

For every construction exercise:

1. Attempt the task using the current application.
2. Inspect the actual rendered result.
3. Compare the workflow with established mapmaking conventions.
4. Identify functional, usability, visual or performance problems.
5. Investigate the underlying cause.
6. Correct the application.
7. Add appropriate regression coverage.
8. Repeat the original task.
9. Inspect the corrected result.
10. Preserve the completed authored content.
11. Continue to the next outstanding requirement.

Do not stop after correcting the first discovered problem.

Do not return control to the owner merely because one individual feature has been improved.

Do not require the owner to repeatedly instruct you to continue.

Continue the entire construction and correction cycle until all applicable authorized requirements have been completed.

If a problem indicates a shared architectural deficiency, investigate and correct that deficiency across affected map families.

---

# 14. Visual quality acceptance

Inspect actual rendered screenshots at meaningful viewing scales.

Evaluate whether:

- A house looks like a finished house.
- A furnished room looks naturally furnished.
- Walls form continuous structures.
- Doors and windows belong to those structures.
- Flooring remains continuous.
- Objects compose naturally over their environment.
- Roads form recognizable networks.
- Forests resemble forests.
- Mountains resemble mountains.
- Settlements resemble coherent settlements.
- Sewers resemble connected utility environments.
- Trains and ships have recognizable interiors.
- Different map scales display appropriate visual detail.

Compare representative results with the established mapmakers researched earlier and the owner's supplied visual references.

The objective is comparable practical quality within our agreed scope, not exact replication of another product's artistic style.

Do not declare visual success solely because the correct number of database records or placed objects exists.

Passing automated tests does not establish artistic acceptance.

The owner retains final visual acceptance.

---

# 15. Performance and data preservation

Maintain all previously established Atlas performance and scalability requirements.

Preserve:

- Sparse map storage.
- Bounded viewport loading.
- Bounded texture caches.
- Appropriate incremental saving.
- Existing large-map capacities.
- Renderer cleanup.
- Established browser memory limits.
- Established responsiveness thresholds.

Do not weaken performance gates to obtain a passing release.

Verify sustained construction sessions, repeated map switching, extensive artwork browsing, multiple layers and frequent editing.

Preserve:

- Existing Worlds.
- Existing Campaigns.
- Owner-created maps.
- Project Earth content.
- Historical revisions.
- Map appearances.
- Artwork versions.
- User permissions.
- Construction kits.
- Templates.
- Existing gameplay integration contracts.

Do not destructively replace existing authored content to simplify architectural corrections.

---

# 16. Comprehensive completion reconciliation

Before declaring completion, reread every applicable authorized Major Pass 5 assignment and supplement.

Create a master completion register covering:

- Original Major Pass 5A through 5F.
- Artwork inventory and completeness supplement.
- Creator artwork protection.
- Project Earth construction supplement.
- Complete Worlds and Atlas coverage supplement.
- Geographic rendering and artwork correction.
- Interrupted Earth authoring recovery.
- Owner-reported wall, flooring and transparency defects.
- Interior construction requirements.
- Professional mapmaker research.
- Interface organization and usability improvements.
- Any other outstanding owner-authorized corrections.

For each individual requirement, record:

- Requirement.
- Implementation status.
- Actual native workflow evidence.
- Relevant authored environment.
- Test results.
- Visual review evidence where applicable.
- Relevant commit.
- Remaining limitations.
- Final disposition.

Do not silently omit earlier requirements because later instructions focused on another problem.

Later corrections are additions to the existing assignment unless the owner explicitly cancels an earlier requirement.

If an applicable requirement remains unfinished, continue working on it.

---

# 17. Final release qualification

After completing the entire implementation, practical construction exercise and correction process, qualify the final exact source.

Complete all required:

- Normal CI validation.
- Environment disaster recovery.
- Ubuntu deployment regression.
- Actual production-image browser tests.
- Native construction regressions.
- Artwork permission and upload tests.
- Worlds integration tests.
- Large-map performance tests.
- Backup and independent restoration.
- Guided migration rehearsal.
- Installed updater acceptance.
- Signed prebuilt publication.
- Independent OCI provenance verification.
- Actual updater eligibility.

Preserve prior failed-test evidence.

Correct failures without weakening assertions, removing workloads or bypassing safeguards.

Do not declare completion while mandatory hosted qualification remains pending.

If a correction changes the source, qualify the corrected source.

Do not combine evidence from different commits to declare an unqualified release complete.

Preserve the last independently deployable release throughout development.

---

# 18. Persistent World and owner delivery

Deliver the actual authored Project Earth World for owner inspection and future Convergence testing.

Include:

- World identity.
- Complete saved map inventory.
- Complete hierarchy.
- Associated Worlds record inventory.
- Saved map revisions.
- Connected environments.
- Artwork dependencies.
- Representative screenshots.
- Appropriate persistent access.
- Verified recovery or supported transfer evidence.

Do not leave the only usable copy inside a disposable test database.

Do not automatically designate the World as public or System Canon.

Do not overwrite the owner's existing content.

Publication and canon designation remain separate owner decisions.

---

# 19. Final comprehensive delivery report

Provide one consolidated completion report containing:

- Professional editor research and sources.
- Comparison matrix.
- Architectural findings.
- Construction and rendering corrections.
- Usability improvements.
- Artwork corrections and additions.
- Project Earth completion.
- Complete map inventory.
- Complete Worlds coverage matrix.
- Native construction walkthroughs.
- Actual rendered screenshots.
- Before-and-after comparisons.
- Defect register.
- Successful native retries.
- Existing-data preservation.
- Performance measurements.
- Security and authorization results.
- Complete test results.
- Final exact source commit.
- Database migration requirements.
- Signed immutable image digest.
- Independent provenance evidence.
- Updater eligibility.
- Exact owner deployment instructions.
- Known limitations.
- Significant decisions made without explicit owner guidance.
- Remaining owner acceptance requirements.

Be explicit about anything incomplete or unverified.

Do not describe partial completion as final completion.

---

# 20. Mandatory autonomous execution and continuity

The owner authorizes continuous autonomous work throughout this assignment and all outstanding Major Pass 5 requirements.

Use professional judgment regarding ordinary:

- Research.
- Implementation.
- Refactoring.
- Interface organization.
- Artwork compatibility.
- Artistic presentation.
- Construction decisions.
- Testing.
- Performance optimization.
- Defect correction.
- Documentation.

Do not stop to ask routine questions.

Do not stop merely because:

- An individual defect has been corrected.
- An internal pass has completed.
- A commit has been pushed.
- A local test has passed.
- A screenshot has been captured.
- A hosted workflow has started.
- One authoring example has been finished.
- A progress report has been provided.
- The conversation context has been compacted.

Maintain a durable task register containing the complete remaining assignment.

Keep it current as work progresses.

If context is compacted, interrupted or resumed, reread the task register, original assignments and outstanding requirements before continuing.

Progress updates are not completion reports.

Do not treat an interruption as authorization to abandon outstanding work.

Continue independently through all remaining authorized implementation, construction, correction, testing and qualification.

Where a genuine blocker requires owner authorization, preserve affected data, document the blocker and continue other independent authorized work wherever possible.

Do not assume authorization for:

- Production changes.
- Irreversible data loss.
- Destructive shared-environment operations.
- Financial commitments.
- Security bypasses.
- Major departures from the established architecture.

Work exclusively on main.

Do not begin Major Pass 6.

Do not expand the launch scope into speculative new functionality.

Finish the agreed application.

---

# Final acceptance standard

Atlas must be a genuinely usable, professionally constructed, visually coherent 2D pixel-art mapmaking application.

It must be capable of producing complete interconnected geographic maps, settlements, furnished buildings, underground environments, mobile structures and other existing supported map families through understandable native workflows.

The standard is not merely that every feature exists.

The standard is that the features work together naturally, produce appropriate results and can be operated comfortably by ordinary creators.

Research established mapmakers, learn from their proven techniques, improve Atlas, use it extensively, correct discovered deficiencies and finish every outstanding authorized Major Pass 5 requirement.

Only stop after completing the full assignment and final technical qualification, or when a genuine authorization blocker prevents further independent progress.

Owner acceptance remains the final gate before Major Pass 6.