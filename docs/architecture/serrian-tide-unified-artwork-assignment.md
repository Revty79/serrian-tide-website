# SERRIAN TIDE — MAJOR PASS 6A–6B
## Unified Artwork Uploading, Direct Appearance Assignment and Complete Usability Redesign

The owner has reviewed the current artwork management experience and determined that it is unnecessarily complicated.

Following a discussion with the planning assistant, the owner has approved a new direction for artwork uploading and assignment throughout Serrian Tide.

This assignment replaces the previously interrupted artwork-upload usability correction. It does not cancel the original Major Pass 6A–6B assignment, character customization corrections, equipment appearance requirements or complete directional movement requirements.

Preserve the existing functional artwork infrastructure.

The objective is to simplify how creators interact with that infrastructure, not to unnecessarily rebuild its underlying storage, authorization or versioning architecture.

Continue autonomously and work exclusively on main.

Do not begin Major Pass 6C.

---

# 1. Fundamental design principle

Artwork should be uploaded directly where the creator intends to use it.

An ordinary creator should not need to understand:

- Internal asset identifiers.
- Sprite alignment identifiers.
- Frame indices.
- Raw animation definitions.
- JSON manifests.
- Package architecture.
- Renderer metadata.
- Internal storage locations.
- Database relationships.

The application should handle those technical details wherever reasonably possible.

A creator should primarily need to:

1. Open the thing they want to give artwork.
2. Choose the type of artwork.
3. Upload the file.
4. Inspect the preview.
5. Save.

Additional configuration should only be required when the application cannot safely determine the correct settings.

---

# 2. One shared artwork infrastructure

Retain one shared artwork storage, ownership, permission, licensing and versioning architecture.

Do not create independent storage systems for races, creatures, equipment, characters, NPCs and Atlas.

Direct contextual upload controls must use the same established artwork services behind the scenes.

The central artwork library remains available for:

- Organization.
- Browsing.
- Collection management.
- Bulk imports.
- Rights management.
- Sharing.
- Version management.
- Advanced configuration.
- Source preservation.
- Portable exports.

However, the central manager must no longer be a mandatory intermediate destination for ordinary artwork assignment.

---

# 3. Distinguish artwork purposes

Different artwork serves different purposes.

Provide clearly labeled and independent artwork slots wherever applicable.

## Illustration or portrait

A single image used to represent the subject in:

- Catalog pages.
- Information pages.
- Character profiles.
- Creature descriptions.
- Race descriptions.
- Other appropriate website interfaces.

## Inventory image

A single image representing an item in:

- Equipment catalogs.
- Inventory.
- Shops.
- Purchasing interfaces.
- Item information panels.

## Gameplay sprite

A static or animated graphical representation used in the future Convergence tabletop.

## Modular appearance component

An individual compatible animated layer used to customize a character's physical appearance.

## Equipped artwork

An appearance layer displayed automatically when the corresponding item is legitimately equipped.

Do not force users to upload an animated spritesheet when they only want to add a normal illustration or inventory image.

Do not treat an ordinary illustration as a fully animated gameplay sprite.

Allow separate artwork for these purposes on the same record.

---

# 4. Direct race artwork management

Add or improve a clearly organized Appearance section within the actual race creation and editing interface.

The race's appearance library should provide appropriate visual categories such as:

- Race illustration.
- Male body types.
- Female body types.
- Additional compatible body variations.
- Hairstyles.
- Facial hair.
- Skin coloration.
- Fur coloration.
- Scale coloration.
- Feather coloration.
- Markings.
- Ears.
- Horns.
- Crests.
- Tails.
- Wings.
- Other applicable racial characteristics.
- Standard clothing.
- Accessories.
- Alternate forms.

Only show categories relevant to the race's actual anatomy and supported appearance system.

Each category must provide an obvious Add artwork action.

When the creator chooses Add artwork under a category, the application must already know:

- The race being edited.
- The intended artwork category.
- The compatible body family.
- The intended destination of the new artwork.

Do not require the creator to manually enter the race or body-family identifier again.

Where multiple body types are compatible, present recognizable body thumbnails and names.

Allow appropriate shared artwork to be used across compatible races without duplicating the underlying files.

Preserve genuine race-specific customization restrictions.

Do not require every race to have identical customization categories.

---

# 5. Direct creature artwork uploading

Add or improve the Appearance section within the actual creature creation and editing interface.

An authorized creator opening an existing creature must be able to:

- Upload or replace its illustration.
- Choose an existing gameplay sprite.
- Upload a new gameplay sprite directly.
- Preview the sprite.
- Preview supported animations.
- Assign the sprite.
- Remove an assigned appearance.
- Add alternate form artwork where applicable.

For example, when editing Wolf, the creator should be able to select Upload sprite, choose the wolf spritesheet, inspect the movement preview and save it directly to that existing creature.

The application must retain the creature's identity and context throughout the operation.

Do not require the creator to navigate to the central artwork manager and then return to search for the newly imported sprite.

Preserve the creature's existing statistics, abilities, anatomy, mechanical size, ownership and history.

Existing creatures without artwork remain completely usable.

---

# 6. Direct equipment and item artwork uploading

Inspect the actual existing Serrian Tide item and equipment creation and editing interfaces.

Add or improve appropriate Appearance controls directly within those interfaces.

For ordinary inventory items, provide a straightforward image upload.

For visually representable equipped items, provide both:

- Inventory image.
- Equipped appearance.

For example, when editing a longsword, the creator should see:

- Upload inventory image.
- Upload equipped artwork.
- Compatible body types.
- Appearance preview.
- Save.

The application already knows that the item is a longsword and which equipment definitions apply.

Use existing item metadata to suggest its appropriate visual role, equipment state and attachment category.

Do not require the creator to repeatedly enter information that already exists in the item definition.

Support appropriate artwork for:

- Weapons.
- Shields.
- Armor.
- Helmets.
- Ordinary clothing.
- Boots.
- Gloves.
- Cloaks.
- Accessories.
- Containers.
- Backpacks.
- Tools.
- Other actual catalog items.

Items that are not visibly worn or wielded do not need an equipped appearance.

Their ordinary inventory images should still be directly uploadable.

For equipment layers that require different artwork for different body structures, provide a simple visual method of adding compatible variants.

The same item may have several compatible appearance layers without creating multiple mechanical item definitions.

Preserve the requirement that actual equipment state determines visible equipped artwork.

Buying or carrying an item must not display it as equipped.

Equipping, replacing and removing items must automatically update the character's appearance.

---

# 7. Direct NPC artwork management

Within the existing NPC creation and editing interfaces, provide straightforward options to:

- Upload a portrait.
- Choose a premade NPC appearance.
- Upload a complete gameplay sprite.
- Customize an appearance.
- Add compatible appearance components.
- Preview movement.
- Save the appearance directly to the NPC.

Premade appearances should remain particularly useful for quickly creating NPCs.

Preserve optional deeper customization.

Preserve NPC identities, mechanical data, equipment and Campaign relationships.

Do not force the G.O.D. to leave NPC creation to register ordinary appearance artwork.

---

# 8. Character appearance management

Preserve the approved player customization design.

Players must be able to:

- Choose their race.
- Choose a compatible male or female body foundation where applicable.
- Select a body type.
- Customize physical features and coloration.
- Select compatible hair and other individual appearance components.
- Select standard clothing.
- Preview their personalized character.
- Save their appearance.

Actual equipped equipment must remain a separate automatically applied visual layer.

Provide appropriate direct artwork import options for authorized private creators without exposing administrative publication privileges.

A creator uploading a private hairstyle should be able to do so without losing their current character customization work.

An existing character must remain fully customizable without recreation.

Do not turn player character customization back into selecting premade complete NPC appearances.

---

# 9. Automatic image and spritesheet detection

Implement a shared artwork intake process that automatically analyzes supported uploaded files.

Where reliably detectable, determine:

- Image dimensions.
- File format.
- Transparency.
- Whether the file matches a supported standard sheet layout.
- Frame dimensions.
- Number of rows.
- Number of columns.
- Supported directional arrangement.
- Applicable standard animation sequence.
- Applicable standard animation timing.
- Appropriate normalized resolution.

Use the upload context and existing artwork specifications.

For example, if a creator uploads a standard four-direction, six-column sprite sheet matching an established body template, the application should configure that layout automatically.

The creator should immediately receive the appropriate directional and animation preview.

Do not require manual frame configuration when the standard format is recognized.

Preserve support for existing artwork formats and published assets.

---

# 10. Intelligent contextual configuration

Use the current editing context to determine technical settings.

Examples:

- Uploading from a creature record suggests a complete creature sprite.
- Uploading from a hairstyle category establishes the appropriate component type.
- Uploading from an armor item establishes an equipment appearance role.
- Uploading from a race's male body category establishes the intended body foundation.
- Uploading from Atlas terrain establishes terrain artwork.
- Uploading from Atlas furniture establishes object artwork.

Automatically generate internal identifiers, hashes and required metadata.

Use established defaults and existing asset specifications.

Where appropriate, inherit settings from the selected existing body or artwork family.

Do not expose internal identifiers in the ordinary upload process.

---

# 11. Handle ambiguous artwork honestly

Automatic detection must not be based on unsafe assumptions.

Image dimensions alone do not always establish:

- The intended animation order.
- The correct body alignment.
- Whether a sheet contains multiple separate objects.
- Whether a sprite is facing the intended direction.
- The correct attachment point.
- Whether an object should occupy one or multiple map cells.

When the application cannot reliably establish an important setting, provide a straightforward visual confirmation.

For example:

"This image could contain either 16 tiles or four larger objects. Which preview is correct?"

Show the available visual interpretations.

Allow the creator to select the correct one.

Do not silently publish incorrectly sliced or incompatible artwork.

Do not promise that arbitrary images can automatically become complete directional animations.

Preserve static artwork as a legitimate supported option while clearly distinguishing it from complete animated coverage.

---

# 12. Visual sprite templates and alignment assistance

Provide downloadable, clearly identified templates for the supported artwork formats.

Templates should be accessible directly from the relevant upload interface.

Include appropriate templates for:

- Male body foundations.
- Female body foundations.
- Compatible hairstyles.
- Facial hair.
- Standard clothing.
- Armor.
- Weapons.
- Shields.
- Accessories.
- Complete creature sprites.
- Alternate forms.

Where a component must match an existing body, allow the creator to select that body visually.

Provide its authorized source template or a suitable alignment guide.

Automatically inherit its compatible:

- Frame grid.
- Resolution.
- Direction order.
- Animation timing.
- Anchor points.
- Alignment metadata.

Preview the new artwork over the selected body.

Allow simple visual alignment corrections where practical.

Do not require creators to manually understand or enter internal alignment names.

Retain the full technical specifications separately for advanced artwork production.

---

# 13. Automatic animation previews

When an uploaded sheet matches a recognized animation standard, automatically provide an appropriate preview.

Use simple controls such as:

- Face forward.
- Face backward.
- Face left.
- Face right.
- Play movement.
- Play idle.
- Pause.

For modular appearance components, show the component on its intended body.

For equipment, show the equipped appearance on a compatible wearer.

For creatures, show the complete creature movement.

Clearly identify missing or incompatible animation frames.

Do not classify an incomplete stationary image as complete official animated artwork.

Preserve all previously authorized complete movement requirements.

---

# 14. Simplify Atlas artwork uploading

This correction also applies to the existing Atlas artwork uploader.

The owner considers its current workflow unnecessarily complicated.

Preserve the accepted Atlas renderer, authored maps, artwork compatibility, permissions and existing functionality.

Improve the user-facing artwork intake process.

Allow an authorized creator to add artwork directly from the Atlas artwork panel while working on a map.

Provide recognizable categories such as:

- Terrain.
- Mountains and geographic relief.
- Vegetation.
- Water.
- Roads and paths.
- Buildings.
- Walls.
- Floors.
- Doors and windows.
- Furniture.
- Vehicles.
- Underground artwork.
- Celestial artwork.
- Individual objects.
- Complete tilesets.
- Construction kits.
- Other applicable artwork.

The creator's current map family should provide useful default context.

Do not require creators to leave the map or lose unsaved work merely to upload another appropriate artwork asset.

---

# 15. Simple Atlas object uploading

Uploading an individual object must be straightforward.

For example, when adding a tree, the application should primarily ask for:

- The artwork file.
- Its name.
- Its intended category.
- Its approximate placement size where necessary.

Provide a visual placement preview.

Use sensible default anchors and placement behavior.

Allow the creator to adjust the visual footprint through understandable controls.

Do not require configuration of a complete tileset when importing one object.

Preserve transparency and the underlying map surface.

Newly imported authorized artwork must become immediately discoverable within the existing Atlas artwork library after the appropriate save or publication step.

---

# 16. Simple Atlas tilesheet uploading

When uploading a sheet containing multiple tiles or objects:

- Inspect its dimensions.
- Suggest compatible slicing arrangements.
- Display the proposed slices visually.
- Allow the creator to correct the arrangement where necessary.
- Preview the resulting individual artwork.
- Provide understandable category and placement options.
- Save the completed artwork.

For standard supported tile sizes, provide convenient automatic configuration.

Do not require manual calculation of frame coordinates or individual image offsets.

If margins or spacing are present, allow simple visual adjustment.

Preserve support for existing portable artwork collections.

---

# 17. Connected terrain and structural artwork

Maintain support for connected artwork such as:

- Walls.
- Roads.
- Fences.
- Railway tracks.
- Pipes.
- Shorelines.
- Terrain transitions.
- Other compatible connected networks.

Where a recognized standard sheet or portable package already declares its connection rules, apply them automatically.

Where configuration is necessary, provide a visual assignment interface.

Allow creators to identify recognizable pieces such as:

- Straight section.
- End piece.
- Corner.
- Junction.
- Crossing.
- Interior tile.
- Outer edge.

Do not require ordinary creators to understand technical adjacency masks or raw tile metadata.

Preserve advanced configuration for more complicated compatible artwork families.

Do not falsely claim that every arbitrary image can automatically produce correct terrain transitions.

---

# 18. Central artwork library redesign

Retain the central artwork manager as a comprehensive organizational tool.

Make it easier to browse artwork by its actual use.

Provide clear categories, thumbnails and search for:

- Race illustrations.
- Character bodies.
- Hair.
- Facial hair.
- Physical characteristics.
- Clothing.
- Equipment.
- Item images.
- Creature illustrations.
- Creature sprites.
- NPC appearances.
- Alternate forms.
- Atlas terrain.
- Atlas structures.
- Atlas objects.
- Tilesets.
- Construction kits.

Identify where artwork is currently assigned, subject to appropriate permissions.

Make newly uploaded artwork easy to locate.

Support authorized collection management, bulk imports, version updates and reuse.

Avoid presenting every technical control on a single overwhelming screen.

---

# 19. Simple and advanced modes

Ordinary uploading should use a simplified workflow by default.

A typical upload should require:

1. Select artwork or drop a file.
2. Confirm its intended use if not already established.
3. Inspect the preview.
4. Supply a name or other genuinely necessary information.
5. Save or publish.

Provide an Advanced settings section for unusual artwork that requires detailed configuration.

Advanced settings may expose the established technical controls when genuinely needed.

Do not remove advanced functionality simply to make the interface look cleaner.

The ordinary creator should not have to open Advanced settings for a correctly formatted standard asset.

---

# 20. Streamlined licensing and publication

Preserve existing artwork ownership, source-rights and licensing safeguards.

For authorized official project-owned artwork, provide a reusable approved project licensing profile where appropriate.

Avoid requiring the owner to repeatedly type identical legitimate project information for every artwork component.

The creator must still be able to confirm that the uploaded artwork is covered by the selected rights declaration.

Do not automatically assume every uploaded image belongs to Serrian Tide.

Private user artwork remains private by default.

Preserve separate permissions for:

- Viewing.
- Use.
- Assignment.
- Modification.
- Sharing.
- Source export.
- Redistribution.

Direct contextual uploads must not bypass any existing authorization or license review requirements.

Where publication is necessary, make the required action clear and convenient.

Do not silently publish private artwork.

---

# 21. Safe upload, assignment and replacement

Ensure the simplified contextual workflow preserves data integrity.

Uploading and assigning artwork must not silently overwrite an existing asset or destroy historical references.

When replacing artwork:

- Retain the existing authorized version as appropriate.
- Present the new artwork for review.
- Apply the new assignment only after confirmation.
- Preserve previous historical references.
- Support cancellation.
- Clearly report success or failure.

If artwork imports successfully but assignment fails, clearly explain what happened and provide a safe retry.

Avoid abandoned or duplicated records caused by interrupted uploads.

Use existing idempotent operations and recovery mechanisms where appropriate.

Preserve the creator's current unsaved character, creature, item, NPC or map changes.

---

# 22. Human-readable feedback

Every upload workflow must communicate clearly:

- What is being uploaded.
- Where it will be used.
- Whether its format was recognized.
- Whether the preview is ready.
- Whether its alignment is compatible.
- Whether authorization or licensing information is required.
- Whether the artwork was saved.
- Whether it was assigned successfully.
- Whether another publication action is needed.

Use ordinary language.

For example:

"Your image has six columns and four rows. Atlas recognized it as a standard animated character sprite."

Or:

"This hairstyle does not match the selected body template. Choose another body or use the matching artwork template."

Do not expose raw database or renderer errors as the normal user experience.

Provide useful contextual question-mark help.

Preserve the established Serrian Tide visual styling.

---

# 23. Future artwork production requirements

The owner and planning assistant intend to produce substantial official artwork independently.

The finished system must support adding new:

- Race body foundations.
- Male and female body types.
- Hairstyles.
- Facial features.
- Race-specific anatomy components.
- Color variations.
- Standard clothing.
- Equipment artwork.
- Item illustrations.
- Creature illustrations.
- Creature sprites.
- NPC appearances.
- Alternate forms.
- Atlas terrain.
- Buildings.
- Furnishings.
- Connected structural artwork.
- Other supported map artwork.

Compatible new artwork must become usable through ordinary website workflows without requiring:

- Source code changes.
- Manual SQL.
- Manually constructed internal identifiers.
- Developer intervention.
- A new website deployment.

Retain original project-owned artwork and portable engine-independent asset definitions for future Serrian Tide products.

---

# 24. Mandatory native acceptance exercises

Use actual rendered website interfaces and ordinary visible controls.

Demonstrate the following workflows from their natural starting locations.

## Race artwork

Open an existing race.

Upload a new male or female body directly from its Appearance section.

Verify that the application recognizes a standard sheet.

Preview its movement.

Save it and verify that it becomes selectable during compatible character creation.

Upload a compatible hairstyle directly from the appropriate racial appearance category.

Verify that it becomes selectable without technical manual configuration.

## Character artwork

Open an existing character.

Assign a newly uploaded compatible component.

Save and reopen the character.

Verify that unsaved appearance choices are not lost when adding new artwork.

## Creature artwork

Open an actual existing creature.

Upload a normal illustration directly.

Upload an animated gameplay sprite directly.

Preview its movement.

Save and reopen the same creature.

Verify that its illustration and gameplay sprite retain their distinct purposes.

## Item artwork

Open an actual existing inventory item.

Upload its image directly.

Verify that the image appears in the appropriate item interface.

Open an actual weapon or armor definition.

Upload compatible equipped artwork directly.

Legitimately equip the item.

Verify that the character's sprite changes automatically.

Remove the item and verify the appearance updates.

## NPC artwork

Open or create an NPC.

Upload a complete appearance directly.

Preview and save it.

Verify exact appearance persistence.

## Atlas artwork

Open an existing map.

Begin editing.

Upload a new transparent object directly from Atlas.

Place it on the map.

Upload a standard tilesheet.

Verify automatic or visually confirmed slicing.

Select and use the resulting artwork.

Upload a representative compatible connected artwork set.

Verify appropriate connected placement.

Confirm that existing unsaved map changes survive the upload workflow.

## Central artwork manager

Locate the newly uploaded artwork.

Verify its organization, version, rights and appropriate assignment information.

Exercise authorized reuse and export.

---

# 25. Usability qualification

Test the application from the perspective of a first-time nontechnical creator.

Measure and compare the ordinary workflow before and after the correction.

For each representative upload, record:

- Number of screens.
- Number of required actions.
- Required manual configuration.
- Technical terminology exposed.
- Repeated information entry.
- Preview clarity.
- Error recovery.
- Whether the creator can complete the task without developer documentation.

Remove unnecessary steps.

For recognized standard files, the ordinary upload process should require little or no technical configuration.

Use actual browser interactions, including real file chooser events.

Do not substitute direct API requests or database edits for user-interface qualification.

Inspect screenshots of the complete workflow.

Test practical desktop and smaller-screen layouts.

Preserve keyboard access and established accessibility behavior.

---

# 26. Existing functionality and safety

Preserve all useful existing functionality, including:

- Race-compatible character customization.
- Existing character appearances.
- Body Shot Bob replacement.
- NPC appearances.
- Creature sprite assignments.
- Equipment-driven appearances.
- Multiple forms.
- Four-direction movement.
- Compatible animation alignment.
- Atlas map authoring.
- Existing map artwork.
- Connected terrain.
- Artwork permissions.
- Historical asset versions.
- Private artwork protections.
- Portable packages.
- Backup and recovery.

Do not rebuild the Atlas renderer or appearance compositor unnecessarily.

Use additive or explicitly reviewed safe migrations where required.

Preserve all existing owner data and prior independently deployable releases.

Do not modify Production.

Shared DEV transitions remain subject to appropriate owner authorization.

---

# 27. Documentation

Provide short, practical instructions using the actual finished interface labels.

Include concise guides for:

- Adding a race illustration.
- Adding a body type.
- Adding a hairstyle.
- Adding standard clothing.
- Adding creature artwork.
- Adding an item image.
- Adding equipped artwork.
- Adding an NPC appearance.
- Adding Atlas object artwork.
- Adding an Atlas tilesheet.
- Adding connected terrain artwork.

Separate ordinary upload instructions from the detailed technical artwork production specification.

Provide actual compatible downloadable templates and example files.

The owner should not need to read technical documentation merely to upload a correctly formatted standard artwork asset.

---

# 28. Complete qualification and delivery

Incorporate this assignment into the durable Major Pass 6A–6B completion register.

Continue all outstanding authorized sprite requirements, including:

- Full race coverage.
- Genuine modular character customization.
- Male and female body foundations.
- Equipment-driven appearance changes.
- Creature assignments.
- NPC appearances.
- Multiple forms.
- Complete directional movement.
- Artwork ownership and compatibility.

Do not stop after completing this individual usability correction.

Complete all required native qualification, security tests, database preservation, regression tests, recovery and exact-source hosted qualification.

Provide:

- Before-and-after workflow comparisons.
- Actual upload screenshots.
- Successful direct race, creature, item, NPC and character examples.
- Successful direct Atlas artwork imports.
- Automatically detected animation examples.
- Compatible artwork templates.
- Remaining unavoidable configuration requirements.
- Complete final source commit.
- Signed release evidence.
- Updater eligibility.
- Exact owner installation instructions.
- Known limitations and decisions.

Owner hands-on acceptance remains separate.

---

# 29. Execution boundaries

The owner authorizes autonomous implementation of this unified artwork usability redesign and all remaining Major Pass 6A–6B requirements.

Use professional judgment regarding routine implementation and interface decisions.

Preserve the agreed direction.

Do not stop for routine questions.

Do not stop after a commit or interim progress report.

Maintain the completion register through interruptions and context compaction.

Work exclusively on main.

Do not modify Production.

Do not destroy existing owner content.

Do not begin Major Pass 6C.

Do not begin graphical tabletop integration, combat or unrelated new development.

---

# FINAL ACCEPTANCE STANDARD

Uploading artwork into Serrian Tide must become a straightforward creator activity rather than a technical configuration exercise.

Races, creatures, characters, NPCs, items and equipment must provide appropriate direct contextual artwork upload and assignment.

Atlas must provide convenient artwork importing without forcing the creator through complicated unrelated management screens.

Standard images and spritesheets should be recognized and configured automatically wherever reliable.

Use visual previews, understandable choices and sensible defaults.

Retain advanced capabilities for unusual artwork without forcing them on ordinary creators.

Preserve the shared artwork infrastructure, ownership, permissions, versioning and existing data.

The owner should be able to produce artwork, open the thing it belongs to, upload it, inspect it and save it.

Finish the complete assignment and present the resulting experience for actual owner testing.