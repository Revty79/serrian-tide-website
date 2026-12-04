# SERRIAN TIDE — ATLAS V2
## Major Pass 5: Advanced Authoring, Historical Maps, Collaboration, Export and Final Atlas Completion

This is one complete continuous Major Pass 5 assignment. Execute all internal passes 5A–5F and their associated corrections, usability requirements and qualification tests as one authorized development assignment.

---

# 1. Mandatory transition from Major Pass 4

Continue from the technically qualified Major Pass 4 candidate:

`153d57b795834a9160254b61edc0eef622797344`

Independent review has confirmed successful exact-source results for:

- Normal validation: 47372860314.
- Environment disaster recovery: 47372860142.
- Ubuntu deployment regression: 47372860470.
- Verified prebuilt publication: 47372860502.

Both Ubuntu jobs and the signed publisher's installed deployment acceptance step passed.

Before beginning substantive Major Pass 5 implementation:

- Complete the Major Pass 4 closing delivery report.
- Confirm exact final source and local/remote main parity.
- Confirm the immutable signed image digest and independent provenance.
- Confirm actual updater eligibility.
- Record the complete artwork inventory and representative environment construction results.
- Preserve the independently deployable Major Pass 4 release.
- Identify unresolved defects or incomplete contractual requirements.
- Resolve significant blockers rather than carrying them into subsequent passes.

Owner artistic, physical-device and hands-on usability acceptance remains separate from automated technical qualification.

The owner authorizes autonomous progression into Major Pass 5 once the technical transition requirements are satisfied.

Do not deploy or modify Production.

---

# 2. Repository and assignment

Continue development in:

`Revty79/serrian-tide-website`

Work exclusively on main.

Complete Major Pass 5A through 5F autonomously.

Major Pass 5 is the final standalone Atlas development and polish assignment before graphical integration with Convergence.

Atlas must emerge from this assignment as a complete, reliable, approachable mapmaking application capable of constructing, maintaining, collaborating on, exporting and printing interconnected environments across all established map families.

Do not revive the retired Atlas engine, old Earth simulation, standalone RPG Creator or old combat execution.

Reuse the accepted Phaser renderer, existing Worlds services, independent Campaign continuity architecture, artwork management, construction tools and guided deployment infrastructure.

---

# 3. Permanent design and usability requirements

The permanent project-wide usability standards recorded in AGENTS.md are mandatory.

Serrian Tide is intended for ordinary players, G.O.D.s, worldbuilders and creators without technical programming knowledge.

Every significant workflow must be:

- Discoverable.
- Understandable.
- Efficient.
- Visually clear.
- Reliable.
- Recoverable.
- Consistent with surrounding features.
- Accessible through ordinary browser interaction.

Prefer sensible defaults and progressive disclosure of advanced controls.

Keep frequently used controls beside the work area.

Do not require users to understand database identifiers, chunk storage, rendering internals or application architecture.

Preserve the established Serrian Tide appearance.

Usability acceptance is distinct from compilation, unit tests and direct API tests.

A feature that works technically but cannot be operated conveniently through the actual rendered interface is not complete.

---

# Major Pass 5A — Historical Eras and Alternate Map Appearances

## 5A.1 Historical map appearances

Integrate map appearances with the existing Worlds chronology, eras and historical records.

Creators must be able to represent how the same location changes over time.

Examples include:

- A wilderness becoming a settlement.
- A village developing into a city.
- Changing political boundaries.
- A castle before and after destruction.
- A dungeon before and after collapse.
- A ship undergoing modification.
- Environmental changes across historical periods.
- Different appearances of a fictional planet or celestial environment.

Do not create a competing historical chronology system.

Use existing World era, calendar and historical-record capabilities.

## 5A.2 Stable map identities

Distinguish a location's stable map identity from its historical appearances and immutable editing revisions.

A map's undo history or saved revision history is not automatically its fictional historical timeline.

Support:

- Named appearances.
- Optional era or historical-date associations.
- Descriptions.
- Explicit active appearance selection.
- Creation from a reviewed existing appearance.
- Independent editing.
- Historical browsing.
- Comparison where practical.
- Archiving without destroying referenced history.

Do not silently overwrite an earlier appearance when creating a later one.

Use existing immutable revisions and sparse chunk sharing where suitable.

Avoid duplicating unchanged artwork or map data unnecessarily.

## 5A.3 Alternate visual appearances

Support creator-authored variations where appropriate, including:

- Day and night.
- Seasonal appearances.
- Intact and damaged environments.
- Different environmental conditions.
- Alternate artistic presentations.

These are explicitly authored map appearances.

Do not introduce automatic weather simulation, lighting engines, seasonal simulation or complex time-driven environmental behavior.

Creators may reuse artwork, layers and existing map versions to construct these appearances.

## 5A.4 World and Campaign separation

Preserve independent World and Campaign continuities.

Historical appearances created inside one Campaign must not change:

- The original World.
- Another Campaign.
- An unrelated map appearance.
- An earlier immutable saved revision.

Source updates must remain explicit, selective and conflict-aware.

Do not automatically synchronize fictional history or active map appearances across Campaigns.

## 5A.5 Native acceptance

Demonstrate an interconnected settlement or building across multiple historical periods.

Create and save distinct appearances, reopen their exact content, compare them and navigate among them.

Verify that the original and two independent Campaign continuities maintain their respective historical appearances.

Demonstrate at least one nonhistorical visual variation.

Preserve exact artwork pins and map connections.

---

# Major Pass 5B — Advanced Authoring and Reusable Construction Tools

## 5B.1 Review existing tools first

Audit the tools already delivered during Major Passes 2–4.

Do not recreate functionality that already exists.

Identify incomplete, inconvenient or unnecessarily complicated authoring workflows and improve them within the existing editor.

## 5B.2 Practical editing improvements

Complete or improve appropriate existing capabilities for:

- Brush sizes.
- Terrain painting.
- Fill operations.
- Lines and rectangles.
- Polygon selections.
- Copy and paste.
- Rotation and mirroring.
- Multi-object selection.
- Object grouping where appropriate.
- Layer duplication and reordering.
- Moving selected content.
- Reusable construction arrangements.
- Area clearing and replacement.
- Map resizing.
- Undo and redo.
- History and checkpoints.

Preserve intentional editing boundaries and protected content.

Avoid introducing operations that require loading or processing an entire enormous map unnecessarily.

## 5B.3 Protected editing and selective replacement

Allow creators to protect manually authored areas or selected content from unintended bulk replacement.

Reuse appropriate existing layer locks, selection protections and immutable history.

Where bulk fill, template placement or terrain replacement would affect existing meaningful content:

- Preview the affected area when practical.
- Respect protected content.
- Provide appropriate warnings.
- Support cancellation.
- Preserve recoverable prior state.

Do not introduce complex procedural generation merely to demonstrate area replacement.

## 5B.4 Construction kits and templates

Complete the existing reusable construction workflow.

Allow authorized creators to conveniently:

- Select a reusable arrangement.
- Save it as an appropriate construction kit or template.
- Name and categorize it.
- Preview it.
- Place it into another appropriate map.
- Rotate or otherwise configure it where supported.
- Edit the placed instance independently.
- Update and version its definition.
- Export it through the supported portable package workflow.

Respect exact artwork references, dependencies, licenses and usage entitlements.

Preserve historical kit and template versions.

Updating a kit must not silently alter previously placed instances.

Do not create separate competing artwork, kit or template managers.

## 5B.5 Cross-collection artwork usability

Review and improve ordinary artwork selection.

Creators must be able to:

- Browse built-in artwork.
- Browse authorized private and shared artwork.
- Search and filter by category, collection, genre and map family.
- Select assets from multiple collections on the same map.
- Return to recently used or previously selected artwork conveniently.
- Find the exact asset associated with selected map content where authorized.

Do not enforce artistic uniformity between collections.

Map-family and genre classifications are recommendations and discovery tools, not unnecessary creative restrictions.

Preserve licensing and authorization boundaries.

## 5B.6 Advanced editing qualification

Exercise these workflows on representative:

- Large world maps.
- Regional maps.
- Settlement maps.
- Detailed interiors.
- Underground maps.
- Mobile structures.
- Celestial maps.

Do not classify a generic isolated tool test as proof that it works correctly in every applicable map family.

---

# Major Pass 5C — Collaboration, Permissions and Revision Management

## 5C.1 Complete existing collaboration capabilities

Review the established Worlds and Atlas ownership, invitation and collaboration systems.

Reuse the existing authorization and editing-control architecture.

Support appropriate workflows for:

- Owner-controlled invitations.
- Authorized editors.
- Read-only collaborators.
- Permission changes.
- Revocation.
- Clear editing availability.
- Existing editing leases or equivalent conflict safeguards.
- Explicit management of editing access.

Do not introduce a separate incompatible collaboration system.

Simultaneous Google Docs-style real-time editing is not required for launch.

Reliable controlled collaboration is preferable to unnecessarily complex concurrent editing.

## 5C.2 Editing and conflict clarity

Make it obvious:

- Who owns the World or map context.
- Whether the current user can edit.
- Whether another authorized editor currently holds editing control.
- Whether the displayed map is current or historical.
- Whether local changes have been saved.
- Whether another version requires review.
- Whether a conflict prevents saving.

Never silently overwrite another creator's accepted changes.

Preserve exact revisions and the existing retry/recovery behavior.

Provide actionable conflict messages.

## 5C.3 Revision and checkpoint management

Complete practical native workflows for:

- Viewing saved map history.
- Creating named checkpoints.
- Inspecting historical revisions.
- Comparing relevant revision information.
- Explicitly restoring a previous version as a new revision.
- Identifying the current version.
- Distinguishing fictional historical appearances from editing history.
- Recovering interrupted saves.

Historical versions must remain immutable.

A restoration must not destroy intervening history.

## 5C.4 Permission boundaries

Enforce authorization server-side for all applicable operations.

Preserve:

- World ownership.
- Campaign-specific authority.
- Collaboration permissions.
- Artwork licensing and usage grants.
- Construction kit permissions.
- G.O.D.-only information.
- Hidden structures and secret connections.
- Protected historical content.

Read-only access must not imply permission to modify or redistribute a map.

World usage permission must not automatically grant unrelated private artwork rights.

Permission revocation must not expose private content through cached projections, exports or stale client state.

## 5C.5 Native collaboration qualification

Use at least three distinct authorized test accounts representing an owner, collaborator/editor and read-only or unauthorized user.

Demonstrate invitations, editing access, controlled changes, conflicting requests, revocation and recovery.

Verify that independent Campaigns remain isolated even when their users possess different permissions.

Retain explicit negative tests for forged requests and unauthorized content access.

---

# Major Pass 5D — Map Export, Printing and Portability

## 5D.1 Image export

Provide native export functionality for all established map families.

Support practical output formats:

- PNG.
- JPEG.
- SVG.
- PDF.

Be explicit about raster and vector behavior. SVG output may contain appropriately embedded raster artwork where necessary; do not falsely represent pixel artwork as independently editable vector geometry.

Support export of:

- Entire maps where resource limits permit.
- Selected regions.
- Current views.
- Specific floors or decks.
- Selected historical appearances.
- Appropriate overview representations.

Avoid allocating enormous full-resolution planetary images in browser memory.

For large maps, provide practical bounded output resolutions, selected-area export or segmented output.

Do not silently reduce quality or truncate output without informing the user.

## 5D.2 Export configuration

Provide clear, approachable options for:

- Output dimensions.
- Resolution or quality.
- Selected map area.
- Visible layers.
- Grid visibility.
- Labels.
- Scale indicators.
- Legends where applicable.
- Map title.
- Background behavior.
- Appropriate attribution.

Use sensible presets.

Advanced configuration should be optional.

Preserve nearest-neighbor pixel rendering where appropriate.

## 5D.3 Player-safe and G.O.D. exports

Allow authorized creators to produce appropriate public/player-facing and G.O.D.-only map outputs.

Public exports must not disclose:

- Secret doors.
- Hidden passages.
- Private notes.
- G.O.D.-only annotations.
- Restricted map locations.
- Unauthorized artwork.
- Protected construction metadata.

Do not rely on merely hiding sensitive browser elements.

Use appropriate server-authorized projections and export checks.

Only users with necessary permissions may produce restricted creator exports.

## 5D.4 Printing

Provide practical print-ready map exports.

Support:

- Common paper sizes.
- Portrait and landscape orientation.
- Fit-to-page.
- Appropriate margins.
- Single-page overview maps.
- Multi-page tiled printing for larger tactical areas.
- Optional visible grid.
- Page identification and alignment where necessary.

Where a tactical print scale is requested, preserve correct physical relationships using the established 3×3-foot logical grid.

Do not assume a traditional five-foot tabletop square.

Allow a creator to choose the physical printed size of a logical cell.

Explain limitations clearly when a requested output cannot fit the selected paper configuration.

## 5D.5 Editable map portability

Review and complete the existing portable artwork, construction-kit and template package mechanisms.

Provide a practical portable editable-map workflow using the established formats and authorization model.

Include appropriate:

- Map document data.
- Stable identities or explicit safe identity remapping.
- Artwork dependencies.
- Required chunk content.
- Scale information.
- Layers.
- Structural and geographic features.
- Authorized metadata.
- Historical appearance information where supported.

Do not include unrelated database records, credentials, private notes or unauthorized artwork.

For connected maps, support explicitly selected map content and documented dependency handling.

Do not introduce an uncontrolled full-World backup or automatic redistribution mechanism.

Editable map packages are not replacements for the established paired server backup and recovery system.

Validate imported content, preserve permissions and reject unsupported or malicious packages.

## 5D.6 Export and import qualification

Demonstrate image and print export across all applicable map families.

Verify:

- Exported visual accuracy.
- Selected layers and grid.
- Correct scale.
- Public/G.O.D. separation.
- Artwork attribution and usage rights.
- Bounded large-map exports.
- Multi-page PDF output.
- Actual PDF rendering and page inspection.
- Editable package validation.
- Import into a separate authorized disposable environment.
- Preservation or safe remapping of identities and dependencies.
- Clear failure and missing-dependency handling.

Do not rely on file creation alone. Inspect the actual resulting outputs.

---

# Major Pass 5E — Final Atlas Usability and Performance

## 5E.1 First-time creator experience

Perform a complete Atlas usability walkthrough from a newly created authorized account.

A creator with no prior technical knowledge should be able to:

1. Create a World.
2. Open Atlas.
3. Select an appropriate map family.
4. Create a map using sensible defaults.
5. Choose built-in artwork.
6. Paint or place meaningful content.
7. Manage layers.
8. Create connected maps.
9. Construct environments.
10. Save and reopen their work.
11. Upload additional artwork.
12. Create historical appearances.
13. Share editing access.
14. Export or print a map.

Correct significant discoverability and workflow problems encountered during this walkthrough.

Do not assume users have read internal architecture documentation.

## 5E.2 Map-family appropriate workspaces

Review whether the ordinary tools and suggested artwork make sense for each map family.

Preserve appropriate differences between:

- Galaxy and star-system maps.
- Constellation and sky charts.
- World and continental maps.
- Regional maps.
- Settlements.
- Interiors.
- Underground environments.
- Mobile structures.
- Tactical environments.

Use appropriate grid defaults, physical calibration, terrain and structure controls.

Keep advanced tools available where meaningful.

Do not force every map family to display every specialized control simultaneously.

## 5E.3 Full-screen and embedded workspace

Retain the accepted full-screen workspace and fallback modes.

Verify:

- Normal pointer interaction.
- Painting at canvas edges.
- Pointer movement outside the canvas.
- Interrupted gestures.
- Intentional camera panning.
- Scroll containment.
- Independent sidebar scrolling.
- Keyboard shortcuts.
- Layer accessibility.
- Map switching.
- Floor switching.
- Artwork selection.
- Save status visibility.
- Entering and exiting full screen.
- Preservation of unsaved changes and camera state.

Keep layer management and common editing operations immediately accessible.

Do not reintroduce page scrolling during map manipulation.

## 5E.4 Artwork uploader final acceptance

The owner previously experienced a visible Choose File control that did not open a file chooser.

Verify the corrected upload workflow again using ordinary pointer interaction with the visible control.

Test:

- Individual images.
- Spritesheets.
- Portable ZIP packages.
- Drag and drop.
- Filename and file-size feedback.
- Validation and preview.
- Clear licensing requirements.
- Import.
- Publication.
- Immediate artwork availability.
- Placement and saving.
- Historical artwork retention.

Test official and private creator workflows.

A directly assigned hidden file input alone is insufficient proof.

If the shared DEV or owner-reported browser behavior differs from owned fixtures, investigate the actual difference.

Do not claim owner acceptance without owner confirmation.

## 5E.5 Starter artwork review

Audit the permanently delivered built-in artwork against all established map families.

Correct essential missing components that prevent meaningful construction.

Verify:

- Relevant default artwork availability.
- Complete starter collection discoverability.
- Suitable terrain and structure components.
- Transparency and edge behavior.
- Meaningful connected paths.
- Recognizable map-scale artwork.
- Appropriate footprints and anchors.
- Working cross-collection combinations.
- Correct licenses and immutable versions.

Do not turn this into extensive artwork production.

The requirement is functional and usable starter coverage.

Additional artistic families and specialty artwork remain ongoing content-production work.

## 5E.6 Performance

Review the actual production application image using representative native browser workloads.

Preserve the established resource safeguards, including the 100-ms sparse-pan p95 and 512-MiB sampled browser-heap acceptance gates.

Test the accepted large-map capabilities:

- 1024×1024 buildings and interiors.
- 4096×4096 underground maps.
- 8192×8192 settlements.
- 8192×8192 regional maps.
- 16384×16384 continental maps.
- 32768×16384 planetary maps.

Retain the separately qualified celestial and mobile map limits.

Use representative populated environments rather than empty-map demonstrations.

Measure:

- Initial loading.
- Camera responsiveness.
- Viewport retrieval.
- Overview rendering.
- Editing latency.
- Incremental save requests.
- Map and floor switching.
- Historical appearance switching.
- Browser memory.
- Server memory.
- Export resource consumption.

Ensure expanded artwork libraries do not require loading every asset before editing begins.

Verify lazy loading, bounded caches and proper renderer cleanup.

Do not raise thresholds, omit workloads or suppress performance failures to qualify the release.

## 5E.7 Documentation and help

Provide concise user-facing guidance within Atlas where necessary.

Cover:

- Getting started.
- Choosing a map family.
- Navigation and editing controls.
- Layers.
- Artwork.
- Connected maps.
- Historical appearances.
- Collaboration.
- Saving and recovery.
- Export and printing.

Prefer contextual help and useful empty states over enormous mandatory tutorials.

Do not require users to consult developer documentation to perform ordinary tasks.

---

# Major Pass 5F — Final Standalone Atlas Qualification

## 5F.1 Complete connected-world demonstration

Use the actual native website to construct and maintain a representative interconnected fictional environment.

Demonstrate applicable connections across:

- Galaxy.
- Star system.
- Planet.
- Continent.
- Region.
- Settlement.
- Building.
- Interior floors.
- Underground environments.
- Mobile structures.
- Celestial charts.

Include appropriate local tactical environments.

Use permanent built-in artwork and separately authorized custom artwork.

Do not begin extensive official World or Earth production.

These are bounded qualification fixtures.

## 5F.2 Advanced authoring proof

Demonstrate:

- Historical map appearances.
- Alternate visual appearances.
- Independent editing.
- Protected content.
- Reusable kits and templates.
- Cross-collection artwork.
- Collaboration.
- Historical revision restoration.
- Interrupted save recovery.
- Image export.
- Print-ready PDF output.
- Editable package portability.

Verify exact persistence and reopening.

## 5F.3 World and Campaign isolation

Preserve the accepted original World and two-Campaign qualification model.

Verify that historical appearances, connected maps, floors, entrances, mobile structures, artwork pins, kits and templates remain correctly associated with their respective continuities.

Test explicit selective source updates and conflict handling.

No change to one Campaign may silently overwrite another Campaign or the original World.

## 5F.4 Security and rights

Verify all applicable authorization, CSRF, ownership, collaboration, licensing, protected-information, upload and export safeguards.

Retain negative tests for:

- Unauthorized map access.
- Unauthorized editing.
- Unauthorized artwork usage.
- Unauthorized export.
- Hidden-information leakage.
- Invalid or malicious packages.
- Stale revisions.
- Forged requests.
- Cross-World references.
- Invalid map relationships.

Do not bypass safeguards to simplify user workflows.

## 5F.5 General website regression

Preserve continued operation of:

- Worlds and World history.
- Heavens and Campaign Builder.
- Realms and character systems.
- The Commons and messaging.
- Authentication and sessions.
- Existing Convergence noncombat preparation.
- Ownership and collaboration.
- Source updates.
- Artwork management.
- Backup and recovery.
- Guided deployment infrastructure.

Do not activate retired legacy Atlas or old combat execution.

## 5F.6 Database and migration qualification

Any required database changes must use additive or explicitly reviewed safe migrations.

Never modify historical committed migration SQL or falsify existing ledger entries.

Extend the guided updater's reviewed migration plan.

Test both:

- Canonical Production migration history.
- The separately repaired DEV migration history.

Preserve every existing account, session, World, Campaign, map, artwork and history record.

Verify:

- Successful migration.
- Exact schema compatibility.
- Paired database/private-file backup.
- Independent restoration.
- Actual-image migration rehearsal.
- Failed migration rollback.
- Interrupted operation recovery.
- Unexpected writer detection.
- Safe forward recovery.
- Incompatible previous application handling.
- Configuration and session preservation.
- Actual signed-image activation.

Retain the permanent advisory-lock protocol and established recovery boundaries.

Preserve the owner's PostgreSQL locale requirements and existing homeserver Docker configuration, persistent storage paths, port 3003 and external tunnel configuration.

Do not modify Production.

Shared DEV migrations, restarts or destructive testing require appropriate separate authorization and recovery safeguards.

Use disposable owned fixtures otherwise.

## 5F.7 Final hosted qualification

Require all applicable exact-source hosted release checks:

- Normal CI.
- Environment disaster recovery.
- Ubuntu website deployment regression.
- Actual-image artwork and guided migration tests.
- Complete native Atlas regression.
- Signed prebuilt publication.
- Installed guided-updater acceptance.
- Independent OCI provenance.
- Actual updater eligibility.

Resolve discovered defects.

Retain prior failures and correction evidence.

Do not qualify a release using skipped checks, weakened safeguards, mismatched commit evidence or unverified images.

---

# 4. Launch-scope restrictions

Major Pass 5 is the completion and polish of the standalone Atlas mapmaker.

Do not introduce additional map families.

Do not implement:

- Graphical Convergence gameplay.
- Actual character movement.
- Initiative execution.
- The combat simulator.
- Strategic warfare.
- Mass combat.
- Fleet combat.
- Vehicle physics.
- Orbital mechanics.
- Dynamic astronomical sky simulation.
- Scientific geographic simulation.
- Extensive procedural World generation.
- Autonomous NPC simulation.
- AI G.O.D. functionality.
- Payment processing.
- Commercial marketplace transactions.
- Standalone RPG Creator.
- Extensive official Earth construction.
- Exhaustive artwork production.
- An unrelated website redesign.
- Major Pass 6.

These are later assignments or post-launch enhancements.

Do not expand scope simply because an interesting capability could be added.

Fix defects, finish planned functionality and preserve a clear path to launch.

---

# 5. Comprehensive completion report

Provide one complete Major Pass 5 delivery report containing:

- Final Major Pass 4 transition evidence.
- Results of all internal passes 5A–5F.
- Full commit identifiers.
- Historical appearance workflows.
- Advanced editing and construction results.
- Collaboration and permission results.
- Revision and conflict-management results.
- Export and printing results.
- Representative exported files.
- Native browser screenshots.
- Actual user-interface walkthroughs.
- Artwork uploader verification.
- Complete starter-artwork readiness.
- Large-map and browser performance measurements.
- World and Campaign isolation evidence.
- Security and hidden-information results.
- Database migrations and compatibility.
- Backup, independent restoration and recovery tests.
- Complete hosted workflow outcomes.
- Exact immutable signed image digest.
- Independent provenance and updater eligibility.
- Exact owner installation and deployment instructions.
- Known limitations.
- Decisions made without explicit owner guidance.
- Deviations and unresolved blockers.
- Remaining owner, artistic and physical-device acceptance requirements.

Distinguish automated technical evidence, actual native-interface evidence and human acceptance.

Do not classify incomplete functionality as finished.

---

# 6. Autonomous execution

The owner authorizes autonomous work throughout this assignment.

Use your best professional judgment on ordinary:

- Implementation decisions.
- Interface layouts.
- Naming.
- Organization.
- Sensible defaults.
- Performance optimization.
- Usability improvements.
- Testing approaches.

Do not stop for routine questions.

Investigate and resolve ordinary technical blockers independently.

Document significant decisions and their reasons.

Do not assume authorization for irreversible data loss, Production modification, financial commitments, weakened security or major departures from the agreed architecture.

Where such a genuine blocker exists, preserve the affected environment and continue independent authorized work where possible.

Continue exclusively on main.

Complete all six internal passes, resolve discovered defects and qualify the complete release.

Stop for independent review and owner acceptance.

Do not begin Major Pass 6 without a new assignment.