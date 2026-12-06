# SERRIAN TIDE — MAJOR PASS 6
## 6A–6B: Sprite Foundation, Character Customization, Race Appearance, NPCs and Creatures

---

# 1. Authorization and development order

The owner has accepted Major Pass 5 for continued development.

The qualified Major Pass 5 baseline is:

`ad8cfbf126a54a3f22fc7b53035f63f53056d134`

Preserve this independently deployable release and its existing data, recovery and qualification evidence.

Continue development in:

`Revty79/serrian-tide-website`

Work exclusively on main.

The owner has clarified the required Major Pass 6 development order:

- 6A — Shared sprite foundation, artwork standards and ownership.
- 6B — Race, character, NPC and creature appearance integration.
- 6C — Atlas integration into Convergence.
- 6D — Session, scene and encounter integration.
- 6E — Multiplayer exploration and G.O.D. controls.
- 6F — Complete graphical tabletop qualification.

This assignment authorizes the complete implementation and qualification of 6A and 6B only.

Do not begin 6C until separately authorized.

The sprite foundation must be functional before integrating maps and graphical participants into Convergence.

---

# 2. Primary objective

Build the permanent graphical appearance system for Serrian Tide.

At completion:

- Races define compatible sprite body families.
- Players customize their appearances during character creation.
- Existing characters can receive or modify appearances.
- Character sheets display personalized character sprites.
- G.O.D.s can customize NPC appearances.
- Creatures have optional default sprite assignments.
- Existing creatures remain usable without assigned sprites.
- Characters and creatures can have multiple form appearances.
- Official and private sprite artwork is managed securely.
- Future Convergence gameplay can consume these appearances directly.
- Official project artwork remains reusable in the future standalone Serrian Tide RPG Creator.

This is not a temporary placeholder token system.

Build the permanent appearance infrastructure on which future graphical tabletop gameplay will depend.

---

# 3. Mandatory visual quality standard

The owner specifically wants exceptionally attractive, recognizable, high-quality 2D pixel-art sprites.

Do not satisfy the assignment with crude silhouettes, colored circles, generic geometric shapes, simplistic stick figures or low-quality programmer artwork.

Fallback tokens are necessary for missing artwork, but they are not substitutes for the actual starter sprite library.

Official starter sprites must be:

- Visually appealing.
- Clearly recognizable.
- Expressive.
- Readable at actual tabletop scale.
- Appropriately proportioned.
- Consistently aligned.
- Professionally composed.
- Suitable for the established Atlas environments.
- Suitable for future graphical tabletop gameplay.
- Worth using as actual character representations.

Use original, project-owned artwork or artwork with appropriate documented reuse rights.

Use the available ImageGen capability where appropriate to produce original artwork.

Do not copy proprietary game sprites.

Review actual rendered sprite results rather than assuming that successful image loading establishes visual quality.

The owner should be able to look at the character customization interface and want to spend time creating their character's appearance.

---

# 4. Professional research and benchmarking

Before finalizing the sprite architecture, investigate established high-quality approaches to 2D character representation.

Research appropriate examples from:

- Classic and modern pixel-art RPGs.
- Tactical RPGs.
- RPG Maker character sprite conventions.
- Modular 2D character customization systems.
- Four-direction movement systems.
- Pixel-art character animation.
- Top-down and three-quarter-view character presentation.
- Creature and monster sprite design.
- Graphical virtual tabletop systems.

Use official documentation, technical references, artwork specifications and representative practical examples.

Evaluate:

- Sprite readability at gameplay scale.
- Visual perspective.
- Body proportions.
- Animation quality.
- Modular appearance composition.
- Equipment and clothing layers.
- Character customization interfaces.
- Creature size variation.
- Directional consistency.
- Transparency and alignment.
- Artwork importing and management.

Maintain a professional comparison register similar to the Major Pass 5 mapmaker benchmark.

Apply relevant established techniques without copying protected artwork or proprietary implementations.

Do not repeat the earlier mistake of developing features without first understanding how mature applications handle the same tasks.

---

# MAJOR PASS 6A — SHARED SPRITE FOUNDATION

# 5. Establish the Serrian Tide sprite standard

Create a permanent, documented, engine-independent sprite artwork specification.

The specification must define:

- Supported image formats.
- Transparent background requirements.
- Source image dimensions.
- Working frame dimensions.
- Spritesheet layout.
- Direction ordering.
- Animation frame ordering.
- Animation timing.
- Idle animation conventions.
- Walking animation conventions.
- Visual perspective.
- Character proportions.
- Pixel density.
- Placement anchors.
- Layer alignment.
- Logical footprints.
- Visual dimensions.
- Supported palette variations.
- Modular appearance component categories.
- Stable asset identifiers.
- Asset versioning.
- Package structure.
- Licensing and provenance metadata.

Use the existing Atlas artwork architecture where appropriate.

The Atlas 64-pixel working standard is a reference, not an arbitrary limit on character artwork resolution.

A larger normalized sprite canvas may be appropriate if it produces better visual quality and modular alignment.

Determine the appropriate dimensions through practical testing.

Do not sacrifice visual quality merely to use a smaller image.

Preserve crisp pixel-art rendering and appropriate nearest-neighbor sampling.

A sprite's image dimensions must remain independent of its mechanical occupied area.

The existing tactical grid represents three-by-three-foot logical cells.

Do not assume every character or creature occupies one cell.

A human, naga, giant spider, horse and dragon may require substantially different visual and mechanical footprints.

Actual mechanical size must come from the existing Serrian Tide rules and entity data, not from arbitrary artwork dimensions.

---

# 6. Shared sprite library architecture

Implement one shared appearance asset architecture that serves all relevant Serrian Tide systems.

Support:

- Official system-owned sprites.
- Creator-owned private sprites.
- Explicitly authorized shared sprites.
- Modular body bases.
- Appearance components.
- Complete character sprites.
- Complete creature sprites.
- NPC appearance presets.
- Animated spritesheets.
- Static sprite artwork.
- Alternate form appearances.
- Stable asset references.
- Immutable published versions where appropriate.
- Artwork metadata.
- Categories and search.
- Ownership and usage rights.

Reuse the accepted artwork storage, import, licensing, authorization and versioning infrastructure wherever appropriate.

Do not create an unnecessarily separate competing artwork permission system.

Sprite assets should have appropriate classifications identifying:

- Body family.
- Compatible race bases.
- Appearance component type.
- Creature type.
- Genre.
- Animation capabilities.
- Supported directions.
- Logical footprint information.
- Relevant placement anchors.

Support efficient lazy loading and bounded browser resource usage.

Do not load the entire sprite library before a user can begin character customization.

---

# 7. Modular sprite composition

Implement an appearance composition system capable of combining compatible visual components.

Potential components include:

- Base body.
- Skin, fur, scales or equivalent coloration.
- Hair.
- Facial hair.
- Ears.
- Horns.
- Crests.
- Tails.
- Wings.
- Markings.
- Clothing.
- Armor.
- Accessories.
- Appropriate visible equipment.

Not every body family will support every component.

The system must understand compatibility rather than allowing arbitrary combinations that produce broken or inappropriate appearances.

Ensure all supported components share compatible:

- Frame dimensions.
- Direction conventions.
- Animation timing.
- Alignment points.
- Body structure.
- Layer ordering.

A modular humanoid hairstyle must not be incorrectly attached to an incompatible serpent or creature body.

Provide meaningful customization without requiring exhaustive artwork production.

Use practical reusable appearance components to create many different recognizable appearances from a modest initial asset library.

---

# 8. Complete custom sprites

Not all characters, NPCs or creatures should use the modular appearance system.

Support complete authorized sprite definitions for:

- Unusual playable races.
- Nonhumanoid characters.
- Animals.
- Monsters.
- Constructs.
- Oozes.
- Large creatures.
- Flying creatures.
- Custom species.
- Other creator-defined entities.

A complete sprite may have its own dimensions, animation frames, direction support and visual anchors.

Do not force every entity into the standard humanoid modular framework.

A dragon must not be treated as an enlarged human sprite.

A naga must not require human leg animations.

An orang must retain appropriate primate characteristics.

An unusual creature must remain usable even when its artwork only provides a static appearance.

---

# 9. Animation foundation

Provide practical initial animation support for:

- Idle appearance.
- Walking or appropriate locomotion.
- Four-direction movement where applicable.

The architecture must accommodate different locomotion types.

Examples include:

- Walking.
- Slithering.
- Crawling.
- Flying.
- Floating.
- Quadrupedal movement.

Do not require all creatures to provide every animation type.

Where an animation is unavailable, provide a sensible static or compatible directional fallback.

Missing animation frames must not result in broken artwork or prevent gameplay.

The initial animation system must be sufficient for future Convergence movement.

Do not implement exhaustive attack animations, spell animations, death animations or elaborate cinematic effects during this assignment.

Preserve architectural support for future expansion.

---

# 10. Sprite artwork management

Extend the existing artwork management experience to support sprite assets.

Official project artwork must be manageable through the appropriate authorized administrative workflow.

Private creators must be able to manage their own sprite collections.

Provide understandable native workflows for:

- Uploading individual sprite artwork.
- Uploading spritesheets.
- Importing supported portable sprite packages.
- Previewing artwork.
- Reviewing transparency.
- Reviewing frame slicing.
- Reviewing animation.
- Selecting body-family compatibility.
- Identifying component categories.
- Configuring anchors.
- Naming and categorizing sprites.
- Recording source and licensing information.
- Publishing authorized versions.
- Sharing artwork.
- Archiving artwork.
- Exporting authorized source packages.

Use the existing visible file chooser and drag-and-drop patterns.

Do not regress the artwork uploader improvements delivered in Major Pass 5.

Validate frame layout, image dimensions, animation references and other metadata before accepting imported assets.

Explain errors in ordinary language.

The owner must be able to produce additional compatible artwork independently and upload it without requiring a website deployment or developer intervention.

---

# 11. Ownership and artwork protection

All user-created or privately uploaded sprites must be private by default.

Preserve the existing distinctions between:

- Viewing artwork.
- Viewing artwork within an authorized character or gameplay environment.
- Using artwork in new creations.
- Modifying artwork.
- Exporting original source artwork.
- Downloading portable source packages.
- Redistribution.
- Explicit authorized sharing.

Seeing another player's character sprite must not automatically grant the right to reuse that sprite.

Viewing a creature during an encounter must not automatically grant access to its creator's original artwork package.

Enforce authorization through:

- Server-side asset delivery.
- Library discovery.
- Appearance assignment.
- Character and creature editing.
- Package export.
- Cached references.
- Future gameplay consumption contracts.

Do not expose protected source artwork through unrestricted public URLs.

Support established grant revocation behavior while preserving legitimately authorized historical references.

Do not promise that browser-visible artwork is absolutely copy-proof.

The requirement is enforceable application-level ownership and usage protection.

---

# 12. Future artwork reuse

Official project-owned artwork must remain reusable in future Serrian Tide products, including the eventual standalone Serrian Tide RPG Creator.

Retain:

- Original master artwork.
- Original generated source images where applicable.
- Transparent spritesheets.
- Individual animation frames where appropriate.
- Portable asset packages.
- Engine-independent metadata.
- Stable asset identifiers.
- Artwork versions.
- Licensing information.
- Source provenance.
- Generation and processing records.

Do not make the artwork usable only through Phaser-specific runtime objects.

The standalone RPG Creator remains outside the current implementation scope.

Private user artwork must not become official project artwork or be included in other products without appropriate authorization.

---

# 13. Official starter sprite library

Produce a modest but meaningful, visually impressive starter sprite library.

The purpose is to validate the complete appearance architecture while providing genuinely usable official artwork.

Do not attempt to produce hundreds or thousands of sprites during this assignment.

Do not provide only one generic humanoid and one generic monster.

## 13.1 Humanoid and playable body bases

Inspect the actual existing Serrian Tide race catalog before finalizing body families.

Provide representative compatible starter bases for relevant body structures, including where applicable:

- Human-like humanoid.
- Elf-like humanoid.
- Short or stocky humanoid.
- Bestial humanoid.
- Naga or serpentine humanoid.
- Orang or primate-like humanoid.
- Other significantly different existing playable body structures.

The naga and orang examples are important demonstrations that the system supports genuinely different anatomical structures rather than simple recoloring of one human base.

Do not invent new playable races solely to demonstrate artwork.

## 13.2 Modular customization components

Provide sufficient compatible components to demonstrate meaningful appearance variation.

Include appropriate representative:

- Body coloration.
- Hairstyles.
- Facial hair.
- Fur or scale variations.
- Clothing.
- Armor.
- Accessories.
- Other body-family-specific appearance options.

Include practical variety across fantasy, modern and science-fiction settings where reasonable.

Serrian Tide is genre-independent.

Do not permanently restrict all official sprites to medieval fantasy clothing.

## 13.3 NPC starter appearances

Provide attractive representative complete or modular appearances for:

- Villagers.
- Merchants.
- Guards.
- Travelers.
- Adventurers.
- Civic officials.
- Other commonly encountered individuals.

NPC appearance presets should be useful immediately without requiring extensive customization.

## 13.4 Creature starter appearances

Inspect the existing creature catalog and select useful representative creatures.

Provide starter artwork demonstrating different body structures and sizes, such as:

- Quadrupedal animal.
- Humanoid enemy.
- Undead creature.
- Serpentine creature.
- Flying creature.
- Large monster.
- Unusual nonhumanoid creature.
- Other representative existing creature types.

Use actual existing creature definitions where appropriate.

Do not modify creature statistics to suit the artwork.

A creature's visual design should communicate its recognizable identity and scale.

## 13.5 Visual qualification

Inspect the starter sprites:

- Individually.
- At enlarged preview scale.
- At intended gameplay scale.
- On representative Atlas terrain.
- Inside a furnished building.
- In a dark underground environment.
- Beside other differently sized sprites.

Check:

- Silhouette readability.
- Color contrast.
- Transparency.
- Alignment.
- Directional consistency.
- Animation quality.
- Appropriate visual proportions.
- Modular layer compatibility.

Use an isolated appearance preview or renderer demonstration for this qualification.

Do not begin actual Convergence integration during 6A.

Provide visual contact sheets and representative animation previews.

Owner artistic acceptance remains separate from automated technical qualification.

---

# MAJOR PASS 6B — RACES, CHARACTERS, NPCS AND CREATURES

# 14. Race appearance integration

Add an Appearance or Sprite foundation section to the existing race creation and editing interface.

Each race must be able to reference an appropriate base sprite family or compatible body framework.

Race selection determines the body structure available during normal character appearance customization.

For example:

- An elf uses an appropriate elf-compatible humanoid body.
- A naga uses a serpent-compatible body.
- An orang uses a primate-compatible body.
- A stocky race uses an appropriate compatible body.
- A race with an unusual anatomy uses its own compatible appearance framework.

A race must not define one mandatory finished appearance for every individual.

Instead, it defines the compatible foundation within which a player customizes their character.

Support:

- Appropriate default body base.
- Compatible body variations.
- Compatible appearance components.
- Optional race-specific features.
- Appropriate appearance restrictions.
- Optional additional form associations.

Enforce compatibility in the saved data and server-side validation, not only by hiding incompatible choices in the interface.

Inspect and preserve existing race data, statistics, abilities and progression.

Do not create appearance-related mechanical bonuses.

---

# 15. Existing race compatibility

Existing races must remain valid without manually assigned appearance data.

Where a compatible default body family can be determined safely, provide a reviewed default or clearly identified compatibility suggestion.

Do not automatically assign fundamentally incorrect anatomical appearances.

Where appropriate artwork does not exist:

- Preserve the race.
- Preserve character creation.
- Provide an understandable fallback.
- Allow an authorized creator to assign a compatible body family later.
- Record the missing artwork in the sprite production inventory.

Do not require every existing race to receive completed official artwork before the system can be used.

---

# 16. Character creation appearance customization

Integrate appearance customization into existing character creation in Realms.

The player should naturally proceed from choosing their race to customizing a compatible graphical appearance.

Provide an attractive, understandable preview interface.

Support appropriate:

- Base body selection.
- Skin, fur or scale coloration.
- Hair styles and colors.
- Facial hair.
- Race-specific physical characteristics.
- Clothing.
- Armor appearance.
- Accessories.
- Premade appearance presets.
- Authorized custom complete sprites.
- Additional compatible visual variations.

The player must be able to see the resulting appearance before saving.

Provide directional and animation previews where supported.

The customization interface must update available choices when the selected race changes.

Do not silently preserve incompatible appearance components after a body-family change.

Explain when an incompatible choice must be replaced.

Use sensible defaults so a player can complete character creation without spending excessive time customizing their appearance.

Allow appearance customization to be optional where appropriate.

---

# 17. Mechanical and cosmetic separation

Appearance selections are cosmetic unless explicitly connected to existing mechanical equipment or form rules.

Choosing armor artwork does not grant armor.

Choosing weapon artwork does not grant a weapon.

Choosing a larger-looking sprite does not increase mechanical character size.

Choosing wings does not grant flight unless the actual character rules already provide it.

Changing visual appearance must not modify:

- Attributes.
- Skills.
- Abilities.
- Race bonuses.
- Equipment statistics.
- Character progression.
- Movement allowances.
- Combat capabilities.
- Creature statistics.

Where matching equipment artwork exists, provide an appropriate architecture for displaying actual equipped items.

Missing equipment artwork must not prevent legitimate equipment usage.

Do not require exhaustive equipment artwork or introduce new equipment mechanics during this assignment.

---

# 18. Existing character appearance management

Add an appropriate appearance-management workflow for existing characters.

Players must be able to:

- Assign an appearance to a character that predates the sprite system.
- Preview a new appearance.
- Modify existing customization.
- Change compatible appearance components.
- Select an authorized complete sprite.
- Save the updated appearance.
- Reopen the character and retrieve the exact saved appearance.

Do not require character recreation.

Preserve all existing character statistics, ownership, campaign associations, equipment, progression and history.

Existing characters without assigned artwork remain fully functional.

---

# 19. Replace Body Shot Bob

Review the existing character sheet graphical representation commonly referred to by the owner as Body Shot Bob.

Replace its generic visual representation with the character's actual saved sprite appearance.

Do not merely add a second unrelated sprite beside the existing placeholder.

Preserve every existing body-location, equipment-slot, targeting-reference and character-sheet function supported by the current representation.

If mechanical overlays or equipment controls need a separate graphical layer, preserve them clearly and accessibly.

A customized sprite's visual shape must not break existing mechanical controls.

Different racial anatomies must not cause existing body-location references to become invalid.

Use the actual character and race rules when determining applicable mechanical body locations.

Do not invent new body-location mechanics solely for artwork.

Retain appropriate fallback behavior for characters without assigned sprites.

Keep character portraits independent of full-body pixel-art appearances where applicable.

---

# 20. One authoritative character appearance

A character's appearance must have one authoritative saved definition.

Reuse that appearance throughout applicable existing interfaces.

Examples include:

- Character creation.
- Character management.
- Character sheets.
- Character roster thumbnails.
- Campaign participant displays.
- Appropriate G.O.D. controls.
- Future Convergence gameplay.

Do not create competing appearance definitions for every interface.

A player should not need to recreate their graphical appearance for every session or campaign.

Preserve appropriate character ownership, versioning and future gameplay reference contracts.

---

# 21. NPC appearance creation and editing

Add an Appearance section to the existing NPC creation and editing workflows.

An authorized G.O.D. must be able to:

- Select an appropriate race-compatible body base.
- Customize an NPC's appearance.
- Select a premade NPC appearance.
- Assign an authorized complete sprite.
- Reuse an appropriate creature appearance where the existing NPC definition supports it.
- Preview the selected appearance.
- Change the appearance later.
- Leave the appearance unassigned.

An NPC with a defined race should normally use the appropriate race-compatible body framework.

Any permitted exceptional appearance override must remain explicit and must not change mechanical race information.

A recurring NPC should retain its saved graphical identity across future sessions and locations.

Preserve existing NPC creation modes, statistics, equipment, permissions and Campaign isolation.

Do not require appearance data to create or use an NPC.

---

# 22. Creature catalog appearance assignment

Add a Sprite Appearance section to the existing creature creation and editing interface.

A creature's appearance should normally be assigned at the creature-definition level.

The G.O.D. should not need to select a new appearance every time that creature is added to an encounter.

Provide workflows to:

- Browse official creature sprites.
- Browse authorized private or shared creature sprites.
- Upload or import appropriate custom artwork through the existing management workflow.
- Assign a default sprite.
- Preview the assigned sprite.
- Change an assigned sprite.
- Remove an assignment.
- Assign alternate form appearances where appropriate.

Preserve the creature's existing identity, mechanical size, attributes, abilities, statistics, skills and other game data.

Artwork must not determine or alter the creature's mechanical capabilities.

---

# 23. Existing creature compatibility

Serrian Tide already has an extensive creature catalog.

Most existing creatures do not currently have sprite assignments.

This must not become a migration problem or gameplay restriction.

All existing creatures must remain valid and usable.

Do not:

- Require recreation of existing creatures.
- Require immediate manual assignment of every creature.
- Force inappropriate placeholder artwork into existing creature records.
- Delete or replace creature definitions.
- Modify creature statistics to accommodate the new appearance system.

Allow authorized creators to assign appropriate sprites to existing creatures at any time.

Creatures without artwork must have a clear neutral fallback representation suitable for future Convergence use.

Missing sprite artwork must never prevent the creature from participating in gameplay.

---

# 24. Creature defaults and future encounter overrides

A creature's assigned default appearance should be available automatically when that creature is used in a future scene or encounter.

Prepare the appearance-reference architecture to permit an authorized G.O.D. to override the appearance of an individual encounter participant where appropriate.

An individual appearance override must not change the original creature catalog definition.

Multiple instances of the same creature may share their default artwork while maintaining distinct participant identities.

Prepare this contract for future Convergence integration.

Do not implement actual encounter execution or graphical combat during this assignment.

---

# 25. Multiple forms and shapeshifting

The appearance architecture must support characters, races, NPCs and creatures that may have multiple forms.

Inspect the existing Serrian Tide race, creature, ability, skill and spell data sufficiently to understand the relevant existing form concepts.

Do not invent transformation mechanics.

Support:

- A primary or natural appearance.
- Additional named form appearances.
- Different compatible body families for separate forms.
- Different complete sprite definitions.
- Different modular appearance definitions.
- Appropriate animation capabilities per form.
- Independent visual dimensions and anchors.
- Associations with existing form definitions where available.

A single character identity must be capable of retaining multiple appearance definitions.

For example, a character's natural humanoid form and an animal transformation should not require separate character records merely to display different sprites.

The same principle applies to creatures with multiple forms.

Distinguish cosmetic appearance selection from actual mechanically authorized transformation.

Do not allow a player to gain mechanical advantages by selecting a different visual form.

Actual rules-driven transformation, mechanical size changes, ability changes and combat resolution belong to the later initiative and combat assignment.

Provide a preview and management interface for saved form appearances now.

---

# 26. Human-readable interface requirements

Apply the permanent project-wide usability standards recorded in AGENTS.md.

The appearance system must feel like an integrated part of Serrian Tide.

Use existing:

- Website styling.
- Cards.
- Buttons.
- Form controls.
- Typography.
- Navigation conventions.
- Contextual help patterns.

Do not create an unrelated developer-oriented interface.

Character customization should be visually engaging and easy to understand.

Creature assignment should be quick and straightforward.

Race appearance setup should clearly communicate which body family is being assigned and why.

NPC customization should support both quick presets and more detailed customization.

Provide appropriate:

- Visible appearance previews.
- Clearly labeled controls.
- Searchable artwork libraries.
- Thumbnail browsing.
- Compatible component filtering.
- Category filters.
- Helpful empty states.
- Missing-artwork explanations.
- Permission feedback.
- Save confirmation.
- Validation feedback.
- Contextual question-mark help.

Do not require ordinary users to understand spritesheet coordinates, internal asset identifiers or renderer architecture merely to choose an appearance.

Keep advanced artwork configuration within the appropriate artwork-management workflow.

---

# 27. Future Convergence compatibility

Prepare clear renderer-neutral contracts through which Convergence can later obtain:

- Character identity.
- NPC identity.
- Creature identity.
- Assigned appearance.
- Active or selected form reference.
- Exact artwork version.
- Modular appearance composition.
- Directional frames.
- Animation information.
- Visual dimensions.
- Placement anchor.
- Logical footprint information.
- Authorized asset references.
- Fallback representation.

Preserve server-side ownership and permission checks.

Convergence must later be able to consume these appearance definitions without creating another independent sprite system.

Serrian Tide is a graphical tabletop roleplaying platform, not an autonomous online RPG.

The future graphical tabletop will support scenarios, exploration, G.O.D.-directed interactions, initiative and combat.

Do not implement actual map integration, multiplayer movement or combat execution in this assignment.

Those remain later Major Pass 6 and Major Pass 7 requirements.

---

# 28. Mandatory native qualification

Use actual rendered website workflows.

Do not rely exclusively on unit tests or direct database operations.

## 28.1 Race appearance qualification

Demonstrate:

- Existing race editing.
- Compatible body-family assignment.
- Different anatomical body families.
- Appropriate customization restrictions.
- Rejection of incompatible saved assignments.
- Existing race usability without assigned artwork.

Include meaningful humanoid, naga and orang appearance examples where those races exist.

## 28.2 Character creation qualification

Create representative characters through the actual existing character creation interface.

Demonstrate:

- Race selection.
- Compatible appearance selection.
- Modular customization.
- Appearance preview.
- Directional or animation preview.
- Saving the completed character.
- Reopening the character.
- Exact appearance persistence.
- Correct character-sheet representation.

Verify that mechanical character data remains correct.

## 28.3 Existing character qualification

Use an existing character created before appearance support.

Assign an appearance, save it, reopen it and modify it.

Verify that the original character identity, equipment, progression and campaign relationships remain intact.

## 28.4 Character sheet qualification

Verify the Body Shot Bob replacement.

Exercise all existing associated body-location and equipment controls.

Test representative different racial body structures.

Confirm that missing or unusual artwork does not break mechanical character-sheet functionality.

## 28.5 NPC qualification

Through the actual G.O.D. interface:

- Create or open an NPC.
- Assign a premade appearance.
- Customize a compatible appearance.
- Save and reopen the NPC.
- Change its appearance.
- Verify its mechanical data and Campaign identity.

Test an NPC without assigned artwork.

## 28.6 Creature qualification

Through the existing creature creation and editing interface:

- Open a creature without an assigned sprite.
- Assign an official sprite.
- Preview and save it.
- Reopen the exact creature.
- Change its assigned sprite.
- Assign authorized custom artwork.
- Remove an assignment.
- Verify fallback behavior.

Preserve all original creature statistics and identities.

## 28.7 Multiple form qualification

Demonstrate one character and one creature retaining multiple distinct form appearances.

Include different body structures where appropriate.

Verify independent saved form definitions and exact reopening.

Confirm that previewing or selecting cosmetic appearances does not alter mechanical attributes or grant transformation abilities.

## 28.8 Artwork qualification

Demonstrate native:

- Individual artwork upload.
- Spritesheet import.
- Portable sprite package import.
- Frame validation.
- Transparency preview.
- Animation preview.
- Modular component assignment.
- Library discovery.
- Version publication.
- Authorized source export.
- Reimport into an independent authorized environment.

Test missing, invalid and incompatible artwork.

## 28.9 Permission qualification

Use distinct authenticated accounts.

Verify:

- Private-by-default sprite ownership.
- Unauthorized library discovery refusal.
- Unauthorized assignment refusal.
- Authorized viewing.
- Authorized use.
- Separate source export rights.
- Sharing.
- Revocation.
- Historical authorized references.
- Direct asset-delivery authorization.
- Campaign isolation.

Test malicious or forged requests.

Do not rely solely on client-side controls.

## 28.10 Visual qualification

Inspect actual screenshots and animation previews.

Verify that:

- Character appearances look attractive.
- Different races have recognizable anatomical distinctions.
- Modular components align correctly.
- Clothing and accessories do not float or clip unnecessarily.
- Direction changes remain visually consistent.
- Walking animations look natural for their body structure.
- Large and small creatures remain distinguishable.
- Sprites remain readable against different Atlas backgrounds.
- Missing artwork has an appropriate fallback.
- Character-sheet representation remains attractive and usable.

Do not declare artistic success solely because technical image-loading tests pass.

---

# 29. Performance requirements

Preserve the established low-spec hardware objective.

Measure representative:

- Sprite library loading.
- Thumbnail browsing.
- Search and filtering.
- Appearance preview responsiveness.
- Modular composition.
- Animation playback.
- Character sheet loading.
- Appearance switching.
- Multiple form previews.
- Browser memory usage.
- Network transfer.

Use lazy loading, appropriate caching and bounded resource consumption.

Do not repeatedly load original high-resolution master artwork when normalized runtime frames are sufficient.

Do not unnecessarily regenerate composite artwork on every interface interaction.

Preserve crisp visual presentation.

Do not sacrifice visual quality through uncontrolled image compression or inappropriate scaling.

Document measured performance and known limitations.

---

# 30. Existing website regression

Preserve all existing Serrian Tide functionality, including:

- Authentication.
- User ownership.
- Realms.
- Character creation.
- Character progression.
- Character sheets.
- Race management.
- Creature management.
- NPC creation.
- Heavens.
- Campaign Builder.
- Worlds.
- Atlas.
- World and Campaign continuity.
- Artwork management.
- Private artwork permissions.
- Historical map appearances.
- The Commons.
- Messaging.
- Existing Convergence preparation.
- Backup and recovery.
- Guided deployment infrastructure.

Do not activate retired Atlas or combat systems.

Do not introduce unrelated changes to completed website sections.

---

# 31. Database and migration safety

Use additive or otherwise explicitly reviewed safe migrations.

Preserve all existing data.

Never modify historical committed migration SQL or falsify migration ledger entries.

Extend the existing guided updater and reviewed migration architecture as necessary.

Qualify both:

- Canonical Production migration history.
- The separately repaired DEV migration history.

Verify preservation of:

- Existing races.
- Existing characters.
- Existing NPCs.
- Existing creatures.
- Existing equipment.
- Existing progression data.
- Existing Worlds and Campaigns.
- Existing Atlas maps.
- Existing artwork.
- Existing permissions.
- Existing histories.
- Existing sessions.

Use the established paired database and private-file recovery architecture.

Verify independent restoration, migration rehearsal, transactional safety, interrupted-operation recovery and appropriate forward recovery.

Preserve the owner's existing server configuration, PostgreSQL locale, Docker storage, persistent mounts, port 3003 and external tunnels.

Do not modify Production.

Shared DEV migrations, writer pauses, restarts or destructive operations require appropriate separate authorization.

Use owned isolated environments where authorization is absent.

---

# 32. Final exact-source qualification

Complete all applicable exact-source hosted release checks.

Require:

- Normal CI validation.
- Environment disaster recovery.
- Ubuntu deployment regression.
- Actual production-image browser tests.
- Native character appearance workflows.
- Native race appearance workflows.
- Native NPC and creature workflows.
- Artwork ownership and import tests.
- Existing website regression.
- Database migration qualification.
- Independent backup and restoration.
- Installed guided-updater acceptance.
- Signed prebuilt publication.
- Independent OCI provenance.
- Actual updater eligibility.

Preserve previous refusal evidence.

Correct discovered failures.

Do not weaken safeguards, remove required workloads or combine evidence from mismatched commits to declare success.

Preserve the last independently deployable release throughout development.

---

# 33. Documentation and owner artwork production

Provide clear documentation enabling the owner to independently produce and import additional sprite artwork.

Include:

- Complete sprite artwork specification.
- Example valid spritesheets.
- Frame layout diagrams.
- Direction and animation conventions.
- Modular component alignment requirements.
- Body-family compatibility rules.
- Creature sprite requirements.
- Multiple form artwork requirements.
- Anchor and footprint guidance.
- Portable package specification.
- Upload and validation instructions.
- Ownership and licensing requirements.
- Artwork naming and organization recommendations.
- Example compatible asset packages.

Provide concise user-facing instructions covering:

- Configuring race appearances.
- Customizing a player character.
- Updating an existing character.
- Creating NPC appearances.
- Assigning creature sprites.
- Managing multiple form appearances.
- Uploading and sharing sprite artwork.

The owner and planning assistant will continue producing additional official artwork independently.

Do not make ongoing artwork production dependent upon developer involvement.

---

# 34. Comprehensive completion report

Provide one consolidated Major Pass 6A–6B completion report.

Include:

- Qualified Major Pass 5 transition evidence.
- Professional research and comparison register.
- Architectural decisions.
- Complete sprite artwork specification.
- Official starter sprite inventory.
- Visual contact sheets.
- Representative animation previews.
- Source artwork and provenance.
- Portable package examples.
- Race appearance integration.
- Character customization workflows.
- Existing character compatibility.
- Body Shot Bob replacement.
- Preserved character-sheet functionality.
- NPC appearance integration.
- Creature appearance integration.
- Existing creature compatibility.
- Multiple form appearance support.
- Ownership and permission results.
- Actual native browser walkthroughs.
- Representative screenshots.
- Performance measurements.
- Existing website regression results.
- Database migrations.
- Backup and recovery results.
- Complete hosted workflow outcomes.
- Exact final source commit.
- Exact signed immutable image digest.
- Independent provenance evidence.
- Actual updater eligibility.
- Exact owner installation instructions.
- Known limitations.
- Remaining artwork production requirements.
- Significant decisions made without explicit owner guidance.
- Deviations and genuine blockers.
- Remaining owner artistic and physical-device acceptance.
- Prepared integration contracts for Major Pass 6C.

Distinguish completed implementation, automated technical qualification, native-interface qualification and owner artistic acceptance.

Do not claim that Convergence gameplay or combat has been implemented.

---

# 35. Mandatory autonomous execution

The owner authorizes autonomous execution throughout the complete 6A and 6B assignment.

Use professional judgment regarding routine:

- Research.
- Architecture.
- Implementation.
- Artwork standards.
- Original starter artwork.
- Interface organization.
- Naming.
- Defaults.
- Animation conventions.
- Testing.
- Performance optimization.
- Defect correction.
- Documentation.

Do not stop to ask routine questions.

Do not stop after:

- Completing the first internal milestone.
- Producing the first sprite collection.
- Completing a migration.
- Pushing a commit.
- Passing a local test.
- Passing a hosted workflow.
- Delivering an interim progress report.
- Encountering context compaction.

Maintain a durable completion register containing all authorized requirements.

Update it as work progresses.

If context is compacted, interrupted or resumed, reread the assignment and register before continuing.

Investigate and resolve ordinary technical problems independently.

Do not require the owner to continually instruct you to resume unfinished work.

If a genuine authorization blocker occurs, preserve affected data and continue independent authorized work wherever possible.

Do not assume authorization for:

- Production modifications.
- Irreversible data loss.
- Destructive shared-environment operations.
- Financial commitments.
- Security bypasses.
- Major departures from the agreed architecture.

---

# 36. Explicit scope restrictions

Do not implement during this assignment:

- Actual Atlas map integration into Convergence.
- Graphical multiplayer gameplay.
- Player movement within live sessions.
- Initiative execution.
- Combat resolution.
- Transformation mechanics.
- Automated spell resolution.
- Elaborate magical effect systems.
- Exhaustive equipment artwork.
- Exhaustive creature artwork.
- Autonomous NPC simulations.
- AI G.O.D. functionality.
- Strategic warfare.
- Mass combat.
- Standalone RPG Creator.
- Payment processing.
- Commercial marketplace transactions.
- Major Pass 6C or subsequent passes.

Prepare appropriate future integration contracts without implementing speculative functionality.

Preserve the established launch scope.

---

# FINAL ACCEPTANCE STANDARD

Major Pass 6A and 6B must deliver a permanent, attractive, secure and extensible sprite appearance system.

Players must be able to customize recognizable race-appropriate character appearances.

Existing characters must be able to receive appearances without recreation.

Character sheets must display personalized appearances while retaining their mechanical functionality.

G.O.D.s must be able to assign or customize NPC appearances.

Creatures must support optional default sprites and multiple form appearances without losing compatibility with existing creature data.

Races must define compatible body structures without imposing one identical finished appearance on every member.

Missing artwork must never prevent legitimate characters, NPCs or creatures from being used.

Official sprites must look genuinely appealing at actual gameplay scale.

Official artwork must remain portable and reusable in future Serrian Tide products.

The result must be ready for subsequent integration into Convergence without requiring another appearance-system rebuild.

Complete every authorized requirement, resolve discovered defects and qualify the final exact release.

Work exclusively on main.

Do not modify Production.

Do not begin Major Pass 6C.

Stop only after completing the full 6A–6B assignment and delivering the comprehensive completion report for independent owner review.