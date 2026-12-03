# SERRIAN TIDE — ATLAS V2
## Major Pass 3: Large Maps, World Construction, Regional Mapping and Settlements

### 1. Assignment and starting position

Continue development of Serrian Tide in `Revty79/serrian-tide-website`, exclusively on `main`.

Major Pass 2 established the independent Phaser-based Atlas V2 renderer, map persistence, core editor, advanced editing, history, recovery, official/private artwork management, portable artwork packages and guided deployment infrastructure.

The latest independently reviewed Major Pass 2 release is:

`82cd119ba063b12199c5691d42619d52bbc78671`

All four required hosted workflows passed for that commit. Preserve its implementation, safety guarantees, documented limitations and recovery evidence.

Confirm the accepted starting state and reconcile any subsequent corrections before implementation. Do not overwrite unfinished owner work.

This assignment covers Major Pass 3A through 3F as one continuous implementation assignment. Complete all internal passes without stopping for routine approval unless a genuine blocker requires owner intervention.

Production deployment remains a separate owner-authorized operation.

---

# 2. Primary objective

Transform Atlas from a general-purpose pixel-art editor into a practical, approachable worldbuilding mapmaker capable of creating:

- Entire planets and fictional worlds.
- Continents.
- Countries, kingdoms and territories.
- States, provinces and regions.
- Cities, towns and villages.
- Connected geographic and settlement locations.

The system must remain genre-independent.

Atlas must support fantasy, historical, modern, military, science fiction, horror, post-apocalyptic and other settings primarily through appropriate artwork, configurable construction tools and reusable content.

Do not build a fantasy-only editor.

Prioritize:

1. Ease of use.
2. Reliable creation and editing.
3. Beautiful maps.
4. Responsive navigation and rendering.
5. Practical large-map support.
6. Reusable artwork and construction systems.
7. Low operating costs.

We are building a tabletop RPG worldbuilding platform, not a scientific planetary simulator.

---

# 3. Non-negotiable architectural requirements

Preserve the established Atlas V2 foundation:

- Browser-native Phaser rendering.
- Logical map coordinates independent of artwork resolution.
- Exactly 3×3-foot tactical cells.
- Configurable physical calibration for non-tactical maps.
- Sparse chunk-based persistence.
- Immutable map revisions and artwork versions.
- Incremental database saves.
- Ownership and collaboration permissions.
- World and Campaign continuity isolation.
- Explicit source inheritance and selective source updates.
- Official and privately owned artwork libraries.
- Portable artwork packages.
- Source, licensing and usage entitlements.
- Device-local recovery and server backup distinction.
- Existing guided migration, deployment and recovery safeguards.

Do not revive the retired Atlas terrain engine, old Earth rendering systems or standalone RPG Creator project.

Reuse appropriate existing Worlds data and services rather than creating competing worldbuilding databases.

Do not introduce mandatory paid services, proprietary mapmaking engines or dedicated server GPU requirements.

---

# Major Pass 3A — Implement Practical Large Maps

## 3A.1 Actual map-size capabilities

Major Pass 2 prepared the architecture for larger maps while retaining the 1024-cell edge limit.

Major Pass 3 must implement substantially larger usable maps.

The intended upper capabilities are:

| Map family | Maximum target |
|---|---:|
| Buildings/interiors | 1024×1024 |
| Dungeons/underground networks | 4096×4096 |
| Cities/settlements | 8192×8192 |
| Regions | 8192×8192 |
| Continents | 16384×16384 |
| Planetary maps | 32768×16384 |

These are capability targets, not minimum dimensions or mandatory defaults.

Support smaller rectangular and square maps, custom dimensions and expandable boundaries.

The planetary, continental, regional and settlement targets are substantive Major Pass 3 implementation requirements. Do not merely document them as future work.

If a target cannot be safely achieved, retain the appropriate safeguards, identify the precise blocker, report the measured achievable limit and provide a concrete correction plan. Do not silently defer it or declare untested functionality complete.

## 3A.2 Storage and data retrieval

Extend the existing sparse immutable chunk architecture rather than replacing it unnecessarily.

Implement efficient windowed or regional retrieval of map content so that opening a large map does not require transferring every populated chunk.

Address the current 32 MiB hydration boundary through bounded retrieval, rather than removing it without an alternative resource safeguard.

Implement:

- On-demand chunk loading.
- Viewport-aware chunk retention.
- Bounded memory caches.
- Efficient spatial queries.
- Incremental modified-chunk saves.
- Efficient immutable revision manifests.
- Preservation of unchanged chunk identities.
- Appropriate database indexes.
- Safe handling of very large logical coordinates.

Where appropriate, use efficient repeated/default terrain representations so uniform oceans, deserts or other extensive backgrounds do not require unnecessary individual cell records.

Do not allocate complete planetary grids in memory.

## 3A.3 Large-map rendering

Extend the shared renderer to support:

- Efficient navigation across large maps.
- Appropriate overview and detail levels.
- Incremental overview updates.
- Zooming from map overview to individual editable areas.
- Bounded texture and object retention.
- Smooth movement across chunk boundaries.
- Accurate coordinate identification.

Do not require a giant canvas, texture or image to represent an entire world.

Maintain the established artwork standard and nearest-neighbor pixel rendering.

## 3A.4 Large-map editing

Ensure the existing editing tools remain reliable at increased dimensions:

- Brush and eraser.
- Lines and rectangles.
- Terrain fill.
- Polygon and rectangle selection.
- Object placement and transforms.
- Layers.
- Undo and redo.
- Map expansion and resizing.
- Checkpoints and history.
- Device recovery.
- Duplication and restoration.

Large operations must have predictable bounds, clear warnings, progress feedback and cancellation where appropriate.

A fill, selection or resize must not freeze the browser by scanning or allocating an entire planetary grid unnecessarily.

Do not silently truncate user edits.

## 3A.5 Qualification

Test progressively larger maps using representative populated content, sparse distant regions, connected terrain, objects and dense local areas.

Demonstrate actual editing, saving, reopening and navigation at the intended map sizes.

Measure:

- Browser memory.
- Server memory.
- Frame responsiveness.
- Initial map transfer.
- Navigation-related transfer.
- Incremental save sizes.
- Database storage.
- Overview generation and updates.
- History and recovery costs.

Include representative 8192-edge settlement/regional maps, 16384-edge continental maps and 32768×16384 planetary maps.

A giant empty map is not sufficient evidence of practical usability.

Do not attempt to populate hundreds of millions of cells individually solely to satisfy a benchmark. Use representative full-world coverage with efficient background and regional content representations.

---

# Major Pass 3B — World and Continental Construction

## 3B.1 World map creation

Create an intuitive world-map creation workflow within Worlds Atlas.

Support:

- Blank world maps.
- Artwork-based terrain construction.
- Configurable physical dimensions and scale.
- Planetary and non-planetary fictional settings.
- Custom map dimensions.
- Continental maps.
- Optional east/west wrapping for planetary maps.
- Clear physical scale indicators.
- Optional simple coordinate references.

Use practical flat cartographic representations. Do not introduce complex spherical rendering or scientific geographic simulation.

A creator must be able to build an Earth-sized planet, a much larger fictional planet or an entirely fictional geographic environment without changing the application code.

## 3B.2 Geographic construction tools

Provide appropriate world-scale authoring for:

- Landmasses.
- Oceans and seas.
- Coastlines.
- Islands and archipelagos.
- Mountain ranges.
- Hills and plateaus.
- Plains and grasslands.
- Forests and jungles.
- Deserts.
- Tundra and snow.
- Swamps and wetlands.
- Volcanic areas.
- Other genre-specific terrain.

Use reusable artwork, terrain brushes and supported automatic transitions.

Provide practical brush sizes and tools suitable for world-scale construction.

Existing terrain should remain manually editable.

## 3B.3 Geographic identities

Allow creators to associate map features with existing Worlds records where appropriate.

Support named continents, regions, countries, territories and meaningful geographic locations without duplicating existing Worlds lore.

Provide editable labels, visibility settings, boundaries and location markers.

Map artwork and existing World records must remain independently editable while retaining their associations.

---

# Major Pass 3C — Regional Maps and Geographic Networks

## 3C.1 Regional authoring

Support detailed regional maps for:

- Countries and kingdoms.
- States and provinces.
- Counties and districts.
- Wilderness regions.
- Islands.
- Mountain ranges.
- Other configurable geographic areas.

Regional maps must have independent artwork, physical scale, dimensions and detail.

They must be linkable to their corresponding location or geographic footprint on a parent map.

## 3C.2 Waterways

Implement practical, editable waterway construction:

- Rivers.
- Streams.
- Lakes.
- Reservoirs.
- Canals.
- Coastlines.
- River branches and junctions.
- Water crossings.

Provide connected artwork placement and configurable widths where appropriate.

Use sensible graphical transitions and editable paths.

Do not require expensive elevation simulations, global hydrology calculations or physically simulated water.

## 3C.3 Transportation networks

Support reusable connected network construction for:

- Paths and trails.
- Roads.
- Highways.
- Railways.
- Bridges and crossings.
- Genre-specific transportation routes.

Provide appropriate straight, curved, corner and junction artwork support.

Use the existing artwork manager and transition metadata rather than hardcoding genre-specific assets into the engine.

## 3C.4 Geographic and regional labels

Support configurable map labels, settlements, landmarks, borders and points of interest.

Provide controls to avoid overwhelming maps with labels at every zoom level.

---

# Major Pass 3D — City, Town and Village Construction

## 3D.1 Settlement creation

Provide a dedicated settlement map workflow built on the existing Atlas editor.

Support:

- Small villages.
- Towns.
- Large cities.
- Modern urban areas.
- Military installations.
- Science-fiction colonies.
- Other configurable settlement types.

Settlements should use the same underlying map architecture, not a separate incompatible editor.

Allow settlement maps to be independently created or linked to a location on a regional or world map.

## 3D.2 Modular settlement construction

Implement practical tools for constructing:

- Streets and paths.
- Districts and neighborhoods.
- Building plots.
- Building exteriors.
- Roofs and walls.
- Parks and open spaces.
- Fences and fortifications.
- Bridges.
- Water features.
- Decorative objects.
- Genre-specific infrastructure.

Support reusable multi-cell artwork and configurable building footprints.

Buildings must retain stable identities and meaningful location associations rather than existing only as unidentifiable painted pixels.

Support editing, moving, rotating, duplicating and removing structures safely.

## 3D.3 Placement and usability

Provide practical placement assistance, including:

- Grid snapping.
- Building alignment.
- Reusable structure placement.
- Connected paths and roads.
- Configurable object footprints.
- Placement previews.
- Appropriate overlap warnings.
- Easy property editing.

Do not make ordinary map creation depend on complex forms or technical configuration.

## 3D.4 Existing Worlds integration

Associate buildings and locations with applicable existing Worlds town, shop and location records.

Preserve existing records, identities, ownership and permissions.

Allow creators to establish a future interior-map connection without requiring the interior itself to be created during this pass.

The full interior, multi-floor, dungeon, underground and vehicle construction tools remain Major Pass 4.

---

# Major Pass 3E — Connected Maps, Construction Kits and Templates

## 3E.1 Connected map hierarchy

Implement meaningful navigation between map scales.

An example hierarchy is:

Planet → Continent → Country → Region → City → Building

Do not require every world to follow that exact hierarchy.

Support:

- Optional hierarchy levels.
- Multiple connected maps.
- Parent-map location anchors or geographic footprints.
- Child-map associations.
- Breadcrumb navigation.
- Opening connected maps directly.
- Returning to the originating map location.
- Safe relinking and removal.
- Prevention of invalid or cyclic hierarchy relationships.

Parent and child maps must retain independent dimensions and physical calibration.

Editing a parent map must not automatically overwrite detailed child maps.

Deleting or archiving a parent must not silently destroy its connected maps or existing World records.

## 3E.2 Campaign continuity

Integrate new map relationships and associated World records with the accepted Major Pass 1 continuity architecture.

An original World and its Campaign copies must maintain independent editable map content and relationships.

Source updates must remain explicit, selective and conflict-aware.

Do not allow Campaign changes to affect the original World or another Campaign.

Preserve artwork permissions independently of World usage permissions.

## 3E.3 Reusable construction kits

Extend the artwork library workflow to support reusable combinations of existing artwork.

Examples:

- Village building kits.
- Modern neighborhood kits.
- Castle exterior kits.
- Road and bridge kits.
- Science-fiction colony kits.
- Vegetation and terrain combinations.

Support reusable object arrangements and appropriate configuration.

Kit definitions must preserve exact artwork references, versions, permissions and provenance.

Updating a kit must not silently modify previously placed instances.

Integrate kits with portable package workflows where appropriate.

## 3E.4 Map templates

Implement reusable map templates appropriate to the scope of this pass.

Examples:

- Blank planetary map.
- Island region.
- Mountainous region.
- Small village.
- Walled town.
- Modern city district.
- Science-fiction colony.

Templates should be editable starting points, not immutable maps or mandatory procedural outputs.

Support simple starting configurations that reduce repetitive setup.

Complex procedural city simulation, full scientific terrain generation and automated creation of entire real-world planets are explicitly outside the scope.

---

# Major Pass 3F — Integrated Qualification and Release

## 3F.1 Native website demonstrations

Use the actual browser-based Atlas interface to create and save representative interconnected maps.

At minimum demonstrate:

### Geographic hierarchy

- A populated planetary overview.
- A continental map.
- A regional map.
- A connected settlement.
- Correct navigation between map levels.

### Fantasy settlement

- Terrain and water.
- Connected roads.
- Buildings and vegetation.
- Named locations.
- Reusable construction components.

### Modern settlement

- Roads and intersections.
- Buildings and public locations.
- Appropriate modern artwork.
- Meaningful connections to regional geography.

### Science-fiction environment

- A colony or futuristic settlement.
- Appropriate imported artwork.
- Connected transportation or infrastructure.
- Reusable genre-specific construction components.

Use original or appropriately licensed artwork.

These examples are disposable qualification fixtures unless separately authorized as permanent content.

Do not begin rebuilding Earth or creating an extensive official World library during this assignment.

## 3F.2 Artwork management regression

Verify:

- Individual artwork upload.
- Spritesheet import.
- Portable package import and export.
- Official publication.
- Private collection permissions.
- Newly published assets becoming available without redeployment.
- Construction kit dependencies.
- Exact historical artwork versions.
- Cross-environment compatibility.
- Preservation through backup and restoration.

Do not introduce artwork-related deployment requirements.

## 3F.3 World and Campaign isolation

Demonstrate that:

- An original World contains a working connected map hierarchy.
- Two independent Campaigns receive authorized versions.
- Each Campaign maintains separate map identities and editable relationships.
- Changing a map in Campaign A does not affect Campaign B or the original.
- Original World changes do not silently overwrite either Campaign.
- Selective source updates preserve appropriate conflict and history behavior.
- Private artwork remains subject to independent usage entitlements.

## 3F.4 General regression testing

Verify continued functionality of:

- Worlds.
- Heavens and Campaign Builder.
- Realms and character functionality.
- The Commons and messaging.
- Existing Convergence noncombat preparation.
- Authentication and sessions.
- Ownership and collaboration.
- Existing map history and checkpoints.
- Device recovery.
- Artwork rights and security.
- Backup and restoration.
- Existing guided migrations and deployment recovery.

The retired Atlas and old combat execution must remain retired.

## 3F.5 Deployment and migration requirements

Any required database migrations must be additive or otherwise explicitly reviewed and safely supported.

Never modify historical committed migration SQL or rewrite migration ledger entries.

Ensure the guided updater recognizes every newly introduced migration and supports an exact reviewed upgrade from accepted prior releases.

Test:

- Existing canonical Production migration history.
- The explicitly repaired DEV migration history.
- Successful upgrades.
- Failed migration rollback.
- Interrupted operation recovery.
- Incompatible previous application recovery.
- Database writer detection.
- Paired database/private-storage recovery.
- Actual signed-image deployment.
- Retention of authentication, persistent storage and server configuration.

Preserve the homeserver's existing Docker storage location, port 3003, database, mounts and external tunnel configuration.

No Production modifications are authorized for development.

## 3F.6 Final qualification

Require all applicable hosted workflows, including:

- Normal CI.
- Environment disaster recovery.
- Ubuntu deployment regression.
- Actual-image application and browser testing.
- Signed prebuilt publication.
- Installed guided-updater acceptance.
- Independent image provenance and updater eligibility.

Do not qualify an incomplete or failing release by weakening tests, increasing limits without evidence, skipping assertions or suppressing diagnostic failures.

---

# 4. Explicit exclusions

Do not implement during Major Pass 3:

- Full interior and multi-floor construction systems.
- Full dungeon, cave, sewer and underground construction systems.
- Ships, spacecraft and mobile-structure construction.
- Graphical Convergence gameplay.
- The rebuilt combat simulator.
- Payment processing.
- Commercial marketplace transactions.
- Scientific planetary simulation.
- A complete Earth recreation.
- Massive official artwork production.
- An unrelated website redesign.

These remain assigned to their appropriate future development stages.

---

# 5. Owner experience requirements

The finished system must allow a creator to:

1. Create a world.
2. Open Atlas.
3. Create a world map.
4. Choose an artwork collection.
5. Paint terrain and establish geographic features.
6. Create a connected regional map.
7. Create a city or village.
8. Build it using reusable artwork and construction kits.
9. Associate locations with existing Worlds records.
10. Save, reopen and navigate the interconnected maps.

The experience must not require database access, server commands, technical knowledge of rendering or custom programming.

Preserve a clean workspace with visible, accessible editing tools attached to the canvas.

Avoid introducing unnecessary settings, panels or workflows that make ordinary map creation difficult.

---

# 6. Required completion report

Provide one comprehensive report covering:

- All internal passes 3A–3F.
- Requirements implemented and verified.
- Full commit identifiers.
- Actual supported map dimensions by family.
- Actual large-map performance measurements.
- Populated-map and connected-map evidence.
- Native application screenshots.
- Artwork and construction-kit workflows.
- World/Campaign isolation results.
- Database migrations and compatibility.
- Backup, restoration and deployment testing.
- Security and permission results.
- Complete hosted workflow outcomes.
- Exact signed image digest and release eligibility.
- Owner deployment instructions.
- Known limitations.
- Decisions made without explicit owner guidance.
- Deviations and unresolved blockers.

Do not describe merely prepared architectural capacity as implemented functionality.

If any intended map size or significant construction workflow remains unimplemented, report that Major Pass 3 is incomplete.

Continue exclusively on main.

Preserve all prior accepted requirements and existing data.

Complete the full authorized assignment autonomously, resolve discovered defects and stop for independent review and owner acceptance before beginning Major Pass 4.