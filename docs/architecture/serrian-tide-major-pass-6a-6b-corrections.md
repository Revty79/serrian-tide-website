# SERRIAN TIDE — MAJOR PASS 6A–6B
## Mandatory Sprite System Completion and Owner Acceptance Corrections

The owner has personally tested the current sprite and appearance implementation.

Substantial good work has been accomplished. The underlying foundation appears to be moving in the correct direction, but the delivered functionality does not yet meet the intended requirements.

Major Pass 6A–6B remains open.

This is a completion and correction assignment, not authorization to discard the existing work or rebuild the entire appearance system.

Preserve the useful architecture, correct its deficiencies and finish the actual intended product.

Work exclusively on main in:

`Revty79/serrian-tide-website`

Do not begin Major Pass 6C.

---

# 1. Review and preserve the existing implementation

Before making changes:

- Review the original Major Pass 6A–6B assignment.
- Review all existing appearance architecture, migrations, artwork and user interfaces.
- Review the actual race, character, creature, NPC, equipment and inventory systems.
- Identify completed functionality that should be preserved.
- Identify incomplete functionality.
- Identify architectural limitations that prevent the intended customization experience.
- Establish a durable completion register covering this correction and all outstanding original requirements.

Do not unnecessarily replace working functionality.

Do not introduce a second competing appearance architecture.

Extend and correct the existing system wherever practical.

---

# 2. Correct the fundamental player character customization workflow

The owner does not want player character creation to revolve around selecting premade complete characters.

Premade complete appearances belong primarily in NPC creation.

Player characters must be genuinely customizable.

The intended player character workflow is:

1. Select a race.
2. Choose an appropriate body type within that race.
3. Select male or female body characteristics, where applicable.
4. Customize physical appearance.
5. Customize appropriate individual appearance components.
6. Preview the resulting character.
7. Save the personalized character appearance.
8. Automatically display actual equipped gear as the character progresses.

The player must feel that they are creating their own character, rather than selecting an existing NPC's appearance.

Do not make premade complete sprite selection the primary character creation workflow.

Optional starting templates are acceptable if they can be completely customized afterward.

---

# 3. Complete the actual race catalog audit

The current implementation appears to omit many existing Serrian Tide races.

This is unacceptable as a finished player character customization system.

Inspect the actual existing race catalog and its definitions.

Do not rely on a short manually selected list of familiar fantasy races.

For every existing playable race, identify:

- Race identity.
- Existing physical description.
- Anatomical structure.
- Existing size information.
- Supported male and female characteristics where applicable.
- Appropriate skin, fur, scale, feather or other coloration.
- Distinguishing physical characteristics.
- Appropriate body families.
- Compatible customization components.
- Appropriate equipment attachment locations.
- Relevant alternate forms.
- Existing transformation-related definitions.
- Current artwork coverage.
- Missing artwork.

Create a complete race appearance coverage matrix.

Every existing playable race must be accounted for.

Do not invent unrelated races or modify existing racial descriptions to fit available artwork.

Do not arbitrarily assign races to unsuitable body families.

---

# 4. Complete race-appropriate body foundations

Race selection must constrain the player's appearance to anatomically compatible body foundations.

For example:

- Elves should have recognizable elven characteristics.
- Naga must retain their appropriate serpentine anatomy.
- Orang must retain the appropriate characteristics of the actual Serrian Tide Orang race.
- Short or stocky races must have appropriately proportioned body options.
- Bestial races must reflect their actual physical descriptions.
- Unusual races must receive suitable compatible body structures.

The owner observed that several currently available sprites appear uniformly green or otherwise visually inappropriate.

Correct this.

Review the actual race descriptions before creating or assigning artwork.

Do not assume all reptilian, serpentine or bestial races are green.

Do not assign unnatural uniform coloration to an entire race unless its actual definition supports that appearance.

The system must support meaningful race-appropriate variation.

---

# 5. Male and female body types

Provide appropriate male and female body foundations for every existing playable race where those distinctions apply.

Do not satisfy this requirement by merely recoloring the same complete sprite.

Provide meaningful compatible physical variation, including appropriate differences in:

- Body shape.
- Physique.
- Proportions.
- Facial characteristics.
- Hair or equivalent features.
- Race-specific anatomical characteristics.

Support additional body types within a race where appropriate.

Examples may include slender, average, muscular, broad, stocky or other compatible body structures.

Do not assume every race follows human anatomy or human physical distinctions.

Use actual Serrian Tide race descriptions and existing character data.

Physical appearance remains cosmetic unless the actual rules explicitly establish a mechanical relationship.

A muscular-looking sprite must not automatically grant additional Strength.

A taller-looking sprite must not arbitrarily change mechanical size.

---

# 6. True modular character customization

Complete the existing appearance compositor so individual character components can be independently selected and combined.

Provide appropriate customization for each race, including:

- Base body type.
- Male and female body foundations.
- Skin coloration.
- Fur coloration.
- Scale coloration.
- Feather coloration.
- Hairstyles.
- Hair colors.
- Facial hair.
- Facial characteristics.
- Ears.
- Horns.
- Crests.
- Tails.
- Wings.
- Markings.
- Tattoos or decorative markings where appropriate.
- Basic clothing.
- Accessories.

Not every race will use every component category.

Present only anatomically compatible options.

For each applicable component category, provide meaningful choices rather than one mandatory component.

Where color customization is appropriate, use controlled palette variations or another suitable recoloring mechanism.

Avoid requiring a completely separate full sprite for every possible color combination.

Changing a hairstyle must not require selecting a different complete character.

Changing skin color must not require replacing all clothing and equipment.

Changing body type must preserve compatible selections and clearly resolve incompatible ones.

---

# 7. Character customization interface

Review and improve the actual character creation experience in Realms.

The appearance editor should include:

- A prominent live character preview.
- Appropriate body type selection.
- Male and female body options where applicable.
- Clearly organized appearance categories.
- Visual thumbnails.
- Color selection.
- Compatible customization options.
- Directional previews.
- Idle and movement previews.
- Sensible default appearance.
- Clear save and reset behavior.
- Contextual help.

The interface must be visually appealing and easy to understand.

A player should be able to customize their character without understanding sprite architecture, frame coordinates, asset identifiers or artwork package specifications.

Do not overwhelm the user with technical asset-management controls.

Use the established Serrian Tide styling.

Review established character customization interfaces and modular sprite editors for effective usability conventions.

The player should be able to create multiple substantially different appearances using the same race foundation.

---

# 8. Existing characters

Retain and fully verify appearance customization for characters created before Major Pass 6.

An existing character must be able to:

- Receive an initial appearance.
- Choose a compatible body type.
- Customize individual appearance components.
- Preview the completed appearance.
- Save the appearance.
- Reopen and modify it later.
- Receive automatic equipment appearance changes.

Preserve all existing:

- Character identities.
- Race assignments.
- Attributes.
- Skills.
- Abilities.
- Progression.
- Equipment.
- Inventory.
- Campaign relationships.
- Ownership.
- History.

Do not require character recreation.

Characters without assigned artwork must remain usable.

---

# 9. Character sheet integration

Complete the replacement of the generic Body Shot Bob representation with the character's actual personalized appearance.

The character sheet must display the same authoritative appearance used throughout the website.

Preserve every existing body-location, equipment-slot and character-sheet interaction.

The displayed sprite must update appropriately when:

- The physical appearance changes.
- Clothing changes.
- Equipment is equipped.
- Equipment is removed.
- Equipment is replaced.
- An authorized appearance form changes in the future.

Do not create a separate manually maintained character-sheet appearance.

Preserve independent character portraits where applicable.

---

# 10. Equipment-driven sprite appearance

This is a mandatory completion requirement, not simply preparation for future work.

The appearance system must automatically reflect a character's actual equipped items when compatible artwork is available.

Review the existing Serrian Tide:

- Item catalog.
- Equipment definitions.
- Inventory system.
- Equipment slots.
- Body locations.
- Equipping and unequipping workflows.
- Shopping and purchasing workflows.
- Weapon handling.
- Armor handling.
- Existing equipment restrictions.

Use these existing systems as the authoritative source of equipment state.

Do not create a second independent cosmetic equipment inventory.

## 10.1 Required appearance behavior

When a player purchases an item, it enters their existing inventory according to the existing game rules.

Purchasing or carrying an item does not automatically display it as equipped.

When the player legitimately equips an item, its compatible artwork becomes part of the displayed appearance.

When the player removes or replaces the item, its appearance is automatically removed or replaced.

For example:

- Equipping a helmet displays the helmet.
- Removing the helmet reveals the appropriate underlying hair or head.
- Equipping chest armor displays that armor.
- Replacing a sword with an axe changes the displayed weapon.
- Equipping a shield displays the shield.
- Removing a cloak removes its visual layer.

The player must not need to manually edit their saved physical appearance every time equipment changes.

## 10.2 Mechanical authority

Actual inventory and equipment records remain authoritative.

Selecting equipment artwork must never:

- Grant an item.
- Purchase an item.
- Equip an item without authorization.
- Grant armor protection.
- Grant weapon damage.
- Grant mechanical abilities.
- Bypass race or equipment restrictions.

Visual equipment layers reflect legitimate equipment state.

Do not confuse cosmetic clothing with actual mechanically equipped items.

---

# 11. Equipment artwork assignment

Review the existing equipment and item creation and editing interfaces.

Add an appropriate authorized appearance assignment workflow for visually representable equipment.

An equipment definition should be capable of referencing compatible artwork for its actual visual role.

Support appropriate artwork associations for:

- Shirts and ordinary clothing.
- Trousers and lower-body clothing.
- Robes.
- Chest armor.
- Helmets.
- Hats.
- Hoods.
- Cloaks.
- Gloves.
- Gauntlets.
- Bracers.
- Boots.
- Belts.
- Backpacks.
- Shields.
- Swords.
- Axes.
- Bows.
- Spears.
- Staves.
- Other weapons.
- Modern equipment.
- Science-fiction equipment.
- Other existing visibly representable equipment categories.

Discover the actual equipment categories and definitions from the existing application.

Do not assume this example list covers everything.

An individual equipment definition may have multiple compatible artwork variants for different anatomical body families.

Use the existing artwork management and permission infrastructure.

Do not require a developer to change source code whenever new equipment artwork is created.

Authorized creators must be able to assign appropriate artwork through the existing management interfaces.

---

# 12. Equipment compatibility across races

Different body structures require different visual equipment arrangements.

Do not assume a standard human armor overlay fits every race.

Support compatible equipment artwork definitions for:

- Standard humanoids.
- Short or stocky humanoids.
- Elven body types.
- Primate-like body types.
- Serpentine bodies.
- Bestial body types.
- Other supported anatomies.

An equipment item may use a common compatible artwork family where appropriate.

Where distinct anatomy requires a different visual representation, support a separate compatible variant.

For example, ordinary humanoid boots must not appear floating beneath a naga.

A shield must align with the appropriate hand, limb or attachment point.

Clothing and armor must follow the compatible body dimensions.

Preserve the actual equipment rules when determining whether the item can be equipped.

Do not invent new restrictions or mechanical capabilities solely because particular artwork is missing.

---

# 13. Layer ordering, occlusion and animation alignment

Complete the visual composition architecture.

Ensure appropriate layering and interaction between:

- Body.
- Hair.
- Facial features.
- Clothing.
- Armor.
- Gloves.
- Boots.
- Helmets.
- Cloaks.
- Accessories.
- Weapons.
- Shields.
- Race-specific physical characteristics.

Support direction-dependent ordering where necessary.

A weapon may appear in front of the body in one direction and behind it in another.

A cloak should render appropriately when the character changes direction.

A helmet may conceal hair that would otherwise protrude incorrectly.

Equipment and appearance components must remain aligned throughout supported idle and movement frames.

Do not allow equipment to float beside the character or detach during animation.

Use compatible anchors, body-family metadata, layering rules and validated frame definitions.

Preserve original pixel-art clarity and transparent composition.

---

# 14. Missing equipment artwork

Existing equipment must remain fully functional even when compatible appearance artwork has not yet been created.

Do not require every item to have artwork before the character can equip or use it.

Provide a predictable visual fallback.

A missing visual must not:

- Remove the legitimate equipment.
- Change its statistics.
- Break character rendering.
- Replace the entire character with an error image.
- Prevent gameplay.

Clearly distinguish an equipped item with missing artwork from an item that is not equipped.

Record all missing equipment artwork in the production inventory.

Do not silently claim complete artwork coverage when some equipment remains visually unsupported.

---

# 15. Complete the NPC appearance workflow

Premade complete appearances belong primarily in NPC creation.

Provide the G.O.D. with a useful library of attractive premade NPC appearances.

Support appropriate role-based examples, such as:

- Villagers.
- Merchants.
- Guards.
- Travelers.
- Officials.
- Adventurers.
- Laborers.
- Craftspeople.
- Scholars.
- Other appropriate existing NPC types.

Support quick assignment without requiring full appearance customization.

Also allow deeper modular customization when the G.O.D. wants to create a distinctive recurring NPC.

NPCs with assigned races must use appropriate compatible body frameworks.

Preserve NPC statistics, ownership, equipment, Campaign identity and existing creation methods.

NPCs must also be capable of displaying actual equipped items when compatible artwork is available.

Do not require an appearance before an NPC can be created or used.

---

# 16. Complete creature sprite support

The owner has been unable to find creatures with assigned sprites.

Investigate the actual creature catalog, assignment workflow and artwork discovery interface.

Determine whether the problem involves:

- Missing artwork.
- Missing assignments.
- Incomplete interface integration.
- Incorrect permissions.
- Missing database registration.
- Undiscoverable controls.
- Deployment or environment differences.
- A combination of these issues.

Correct the actual cause.

Do not treat an isolated demonstration sprite as sufficient evidence that creature appearance support is complete.

---

# 17. Creature catalog integration

The existing creature creation and editing interface must provide a clear Sprite Appearance section.

Authorized creators must be able to:

- Browse available creature sprites.
- Preview complete creature appearances.
- Preview supported animations.
- Assign a default sprite.
- Change the assigned sprite.
- Remove the assigned sprite.
- Import compatible custom artwork.
- Assign alternate form appearances.
- Save and reopen the creature.

A creature's default appearance must remain associated with its existing creature definition.

When that creature is later selected for a scenario or encounter, its assigned appearance must be available automatically.

Do not require the G.O.D. to manually select the same creature artwork each time the creature is used.

Prepare the existing appearance contract for individual encounter overrides without modifying the original creature definition.

Actual encounter execution remains a later assignment.

---

# 18. Actual creature artwork and assignments

Audit the complete existing creature catalog.

Identify:

- Existing creatures with assigned artwork.
- Existing creatures without assigned artwork.
- Creatures with compatible reusable visual families.
- Creatures requiring distinct complete sprites.
- Creatures with multiple forms.
- Different anatomical structures and sizes.
- Existing creature definitions suitable for immediate official artwork assignment.

Produce meaningful original starter creature artwork.

Include recognizable examples across actual existing creature categories, including suitable animals, humanoid enemies, undead, monsters, flying creatures, serpentine creatures and large creatures.

Do not invent creature statistics or new creature definitions simply to demonstrate artwork.

Provide actual saved assignments for authorized official creature definitions so the owner can locate and inspect working examples in the real creature catalog.

Assignments must be applied only through an appropriate authorized, reviewed workflow.

Do not overwrite creator-owned creature appearances or modify unauthorized shared records.

If shared DEV requires a controlled content transition, migration or separate authorization, provide the exact requirement and continue other independent work.

Existing creatures without sprites must remain fully usable.

---

# 19. Multiple forms and alternate appearances

Preserve and complete the multiple-form appearance foundation.

Review existing race abilities, creature abilities, skills, spells and relevant transformation definitions.

Support distinct appearances for:

- Natural forms.
- Alternate racial forms.
- Creature transformations.
- Shapeshifting forms.
- Other existing mechanically defined forms.

Each form may have a different:

- Body family.
- Appearance composition.
- Complete sprite.
- Visual dimensions.
- Anchor.
- Animation.
- Equipment compatibility.

The same character or creature identity must be retained.

Do not require duplicate character records simply to represent another form.

Preserve the distinction between appearance management and actual transformation mechanics.

Players must not gain mechanical transformation abilities by selecting a cosmetic appearance.

Actual rules-driven transformation remains part of the later combat and initiative development.

---

# 20. Complete artwork coverage and production plan

The owner wants the appearance system finished properly, including support for every existing playable race and meaningful equipment-driven customization.

Do not reduce complete race coverage to a few representative body families.

Create a comprehensive machine-readable and human-readable artwork production inventory based on the actual Serrian Tide catalog.

Include:

## Race inventory

- Every existing playable race.
- Compatible body families.
- Male and female body foundations where applicable.
- Body type variants.
- Race-appropriate physical coloration.
- Required modular customization components.
- Current artwork coverage.
- Missing components.

## Creature inventory

- Every existing creature definition.
- Existing assigned artwork.
- Compatible artwork families.
- Required unique sprites.
- Alternate form requirements.
- Missing artwork.

## Equipment inventory

- Every existing visually representable equipment definition.
- Equipment category.
- Existing equipment slots.
- Appropriate visual layer.
- Compatible body families.
- Available artwork variants.
- Missing artwork variants.
- Potential reusable artwork families.

Do not unnecessarily create separate identical artwork for every item when a compatible shared visual definition accurately represents multiple items.

Do not automatically assign inappropriate shared artwork merely to increase coverage counts.

The owner and planning assistant will continue expanding the official artwork library.

Provide a practical production system through which the owner can create, validate, import and assign further artwork without developer intervention.

---

# 21. Mandatory visual quality

The owner expects attractive, polished 2D pixel-art character and creature sprites.

The artwork must not look like temporary programmer placeholders.

Use available original image-generation capabilities where appropriate.

Retain the original source images, processing records, transparent runtime artwork and portable asset packages.

Inspect actual rendered results.

Pay particular attention to:

- Recognizable racial anatomy.
- Appropriate skin, fur and scale coloration.
- Male and female body variation.
- Distinct character silhouettes.
- Natural proportions.
- Clothing fit.
- Equipment alignment.
- Consistent visual perspective.
- Directional consistency.
- Animation quality.
- Transparency.
- Visual contrast.
- Readability at actual gameplay scale.

Test appearances against:

- Grassland terrain.
- Settlement streets.
- Furnished interiors.
- Dark underground environments.
- Different visual scales.

Do not sacrifice artwork quality simply to increase the number of generated assets.

Do not count recolored complete premade characters as proof of genuine modular customization.

Provide rendered contact sheets, appearance comparisons and representative animation previews for owner review.

---

# 22. Artwork management and independent expansion

The owner must be able to extend every supported appearance family without requiring source code changes.

Complete appropriate native management workflows for:

- Body base artwork.
- Male and female body variants.
- Customization components.
- Color palettes.
- Clothing layers.
- Equipment artwork.
- Creature sprites.
- NPC presets.
- Alternate form artwork.
- Compatible animations.
- Race appearance assignments.
- Equipment appearance assignments.
- Creature appearance assignments.

Reuse the existing authorized artwork-management architecture.

Provide clear upload validation, previews, compatibility warnings and understandable error messages.

Document complete working asset packages.

Do not require the owner to manually edit database records or application source files to add artwork.

Retain engine-independent specifications and original project-owned artwork for the eventual standalone Serrian Tide RPG Creator.

---

# 23. Ownership and private artwork protection

Preserve all existing artwork ownership and entitlement protections.

Private artwork must remain private by default.

Viewing a character, NPC, creature or equipped item does not grant permission to reuse its original artwork.

Enforce separate permissions for:

- Asset discovery.
- Appearance assignment.
- Authorized rendering.
- New usage.
- Modification.
- Sharing.
- Source export.
- Portable package export.
- Redistribution.

Ensure equipment-driven appearance rendering does not introduce an authorization bypass.

For example, a character must not gain unauthorized access to someone else's private sprite artwork simply by acquiring an item associated with that artwork.

Use appropriate authorized fallbacks.

Preserve historical references and established revocation behavior.

Private creator artwork must not become official project-owned content without appropriate authorization.

---

# 24. Human-readable usability review

Conduct actual native usability testing across all affected interfaces.

Review:

- Race creation and editing.
- Character creation.
- Existing character appearance management.
- Character sheets.
- Equipment creation and editing.
- Inventory management.
- Equipment management.
- NPC creation.
- Creature creation and editing.
- Artwork management.
- Multiple form management.

Ensure users understand what they are selecting and what the resulting appearance means.

Provide meaningful contextual help.

Keep technical artwork configuration separate from ordinary character customization.

Correct confusing controls, missing previews, inappropriate defaults, hidden actions and unnecessarily repetitive operations.

Do not assume a functioning API establishes usability.

---

# 25. Mandatory native acceptance exercises

Perform complete actual browser walkthroughs using the rendered website.

## 25.1 Race coverage

Verify every existing playable race has an appropriate compatible appearance foundation.

Demonstrate representative male and female body options and meaningful coloration.

Record any genuinely missing visual content separately.

Do not label incomplete race customization coverage as complete.

## 25.2 Genuine player customization

Create at least two visually distinct characters of the same race using the same underlying body family.

Independently customize body type, physical coloration, hair or equivalent features, clothing and applicable accessories.

Verify that the resulting appearances are genuinely assembled from individual compatible components.

Repeat with materially different racial anatomy, including naga and orang where present.

## 25.3 Existing characters

Open characters created before appearance support.

Assign and customize appearances.

Save, reopen and modify them.

Verify that all existing mechanical data, equipment, inventory, progression and relationships remain intact.

## 25.4 Equipment-driven appearance

Use actual existing inventory and equipment workflows.

Demonstrate:

1. A character begins with ordinary clothing.
2. The character legitimately acquires a new item.
3. The item enters inventory.
4. The unequipped item does not appear as equipped artwork.
5. The character equips the item.
6. The displayed sprite automatically updates.
7. The character replaces the item.
8. The displayed sprite automatically changes.
9. The character removes the item.
10. The original underlying appearance returns.
11. The character is saved and reopened.
12. The exact equipped appearance remains correct.

Exercise representative helmets, chest armor, weapons, shields and other supported equipment.

Include a nonstandard anatomical body family.

Test missing and incompatible equipment artwork without breaking legitimate mechanical equipment usage.

Do not substitute a manually changed appearance preview for actual equipment integration.

## 25.5 NPC appearances

Create or open a real NPC through the existing G.O.D. interface.

Assign a premade NPC appearance.

Customize it further.

Verify saved appearance persistence and appropriate equipment rendering.

## 25.6 Creature appearances

Open actual existing creature definitions.

Assign recognizable official creature sprites.

Save and reopen them.

Demonstrate the visible assigned appearance in the real creature interface.

Assign a custom authorized sprite.

Change and remove an assignment.

Verify fallback behavior and preservation of all original mechanical data.

## 25.7 Multiple forms

Create or open a character and creature with distinct form appearances.

Verify separate compatible body structures, animations and saved appearance references.

Confirm cosmetic management does not alter mechanical transformation permissions.

## 25.8 Artwork ownership

Use separate authenticated accounts to verify private artwork ownership, authorized sharing, assignment restrictions, source-export permissions and revocation.

Include equipment-driven rendering and custom creature artwork.

Test direct unauthorized requests.

## 25.9 Visual review

Capture actual rendered results.

Include:

- Multiple customized player characters.
- Different male and female body types.
- Different racial anatomies.
- Equipment changes before and after equipping.
- NPC presets.
- Creature catalog appearances.
- Alternate forms.
- Directional and movement frames.
- Character-sheet appearance.

Review the results for actual visual quality.

Correct obvious alignment, proportion, transparency and layering defects before declaring completion.

---

# 26. Database and migration safety

Preserve all existing database content.

Use additive or explicitly reviewed safe migrations.

Never rewrite historical migrations or falsify ledger entries.

Preserve the last independently deployable release.

Extend and qualify the existing guided updater where necessary.

Verify preservation of existing:

- Races.
- Characters.
- NPCs.
- Creatures.
- Inventory.
- Equipment.
- Shops.
- Character progression.
- Worlds.
- Campaigns.
- Atlas maps.
- Artwork.
- Permissions.
- Historical records.
- Sessions.

Retain the established paired database and private-file backup, independent restoration, migration rehearsal and forward-recovery safeguards.

Do not modify Production.

Shared DEV migrations, writer pauses or destructive operations require appropriate separate authorization.

---

# 27. Final qualification

Complete all applicable original Major Pass 6A–6B requirements and this corrective assignment.

Perform the required exact-source:

- Normal CI.
- Environment disaster recovery.
- Ubuntu deployment regression.
- Actual production-image browser tests.
- Native appearance customization tests.
- Equipment and inventory integration tests.
- Race compatibility tests.
- NPC and creature appearance tests.
- Artwork permission tests.
- Existing website regression.
- Database migration qualification.
- Independent backup and restoration.
- Installed updater acceptance.
- Signed publication.
- Independent OCI verification.
- Actual updater eligibility.

Do not weaken existing tests or safeguards.

Preserve previous failures and correction evidence.

Do not declare the assignment complete merely because another signed release is available.

---

# 28. Comprehensive completion report

Provide one consolidated completion report containing:

- Existing implementation preserved.
- Deficiencies identified.
- Corrections completed.
- Complete race coverage matrix.
- Male and female body foundation inventory.
- Genuine modular customization workflows.
- Actual character appearance screenshots.
- Existing character compatibility.
- Character-sheet integration.
- Equipment and inventory integration.
- Automatic equipment appearance changes.
- Equipment artwork assignment workflow.
- Equipment compatibility across body families.
- NPC preset and customization workflows.
- Creature artwork inventory.
- Actual creature assignments.
- Multiple-form appearance support.
- Artwork ownership and permissions.
- Complete missing-artwork production inventory.
- Sprite artwork specifications.
- Example portable packages.
- Native browser test evidence.
- Visual comparisons.
- Performance measurements.
- Database migration evidence.
- Backup and recovery evidence.
- Final exact source commit.
- Signed immutable image digest.
- Independent provenance.
- Updater eligibility.
- Exact installation instructions.
- Known limitations.
- Significant decisions made without explicit owner guidance.
- Genuine remaining authorization blockers.
- Remaining human artistic acceptance.

Clearly distinguish the appearance system's completed functionality from artwork content that still needs to be produced.

Do not describe missing artwork as completed artwork.

Do not describe an architecture capable of future equipment visualization as a working equipment visualization system unless actual equipping and unequipping have been demonstrated.

---

# 29. Autonomous execution and completion discipline

The owner authorizes autonomous completion of this corrective assignment and the remaining original Major Pass 6A–6B requirements.

Use professional judgment regarding routine implementation, artwork, architecture, interface organization, testing and defect correction.

Do not stop after correcting one issue.

Do not stop after creating one new artwork pack.

Do not stop after a commit.

Do not stop merely because tests have passed.

Do not stop because context has compacted.

Maintain and reread the durable completion register.

Continue independently through all outstanding authorized requirements.

Where a genuine authorization blocker exists, preserve affected content and continue other independent work.

Do not require the owner to repeatedly instruct you to resume unfinished tasks.

---

# 30. Scope boundaries

Do not begin:

- Major Pass 6C.
- Actual Convergence map integration.
- Multiplayer exploration.
- Initiative execution.
- Combat resolution.
- Actual transformation mechanics.
- Automated spell resolution.
- Standalone RPG Creator development.
- Payment processing.
- Commercial marketplace transactions.

The appearance system must be completed correctly before it becomes a dependency of those later systems.

---

# FINAL ACCEPTANCE STANDARD

The owner acknowledges the good foundational work already accomplished.

The assignment is to finish that work, not replace it unnecessarily.

Player characters must be genuinely customizable individuals, not selections from a collection of premade NPCs.

Every existing playable race must receive anatomically appropriate appearance support, meaningful body and coloration variation, and male and female body foundations where applicable.

Existing characters must support appearance assignment and customization without recreation.

NPCs must support convenient premade appearances and optional deeper customization.

Creatures must have visible, functional default sprite assignment workflows and meaningful actual artwork coverage.

Actual equipped items must automatically contribute appropriate visual layers to character and NPC appearances.

The owner must be able to expand the artwork library, assign new equipment visuals and add creature sprites without requiring programming changes.

Sprites must look genuinely attractive and professionally composed.

Preserve existing data, mechanics, permissions and useful architectural work.

Complete every developer-actionable requirement, qualify the exact resulting release and deliver the finished system for independent owner acceptance.

Work exclusively on main.

Do not modify Production.

Do not begin Major Pass 6C.