# CODY — CURRENT PASS SUPPLEMENT
## Campaign Creature Availability and Selection

This is an additive supplement to your current implementation pass.
Continue all previously assigned work. Do not replace, abandon,
or reduce the existing scope.

## 1. Objective

Implement campaign-specific Creature availability using the existing
Campaign Race selection system as the primary design reference.

The G.O.D. must be able to determine which Creatures exist within
each Campaign independently of the master Creature catalog.

A Campaign should be able to contain every available Creature,
a selected collection of Creatures, or no Creatures at all.

## 2. Review Existing Implementation

Before implementation, inspect the existing Race selection,
campaign catalog visibility, Creature definitions, Creature NPCs,
Encounter participants and campaign permissions.

Specifically review:

- campaign-workspace.tsx
- campaign-race-selector.tsx
- campaign-race-tree.ts
- campaign-catalog-service.ts
- campaign-create-form.tsx
- Campaign administration actions and database schema
- Existing Creature selection and creation workflows

Reuse established architecture, components, styling, permissions
and persistence patterns wherever appropriate.

Avoid introducing a second independent catalog management system.

## 3. Campaign Settings

Add a dedicated Creatures section alongside Races and Skills
within Campaign administration.

Make Creature selection available during both Campaign creation
and subsequent Campaign editing.

Follow the existing Race selection interface with two primary panels:

### All Creatures

- Display the complete Creature catalog available to the creator.
- Include authorized official and custom Creatures.
- Support searching by name.
- Support filtering by existing Creature classifications.
- Preserve existing Creature families, variants and relationships.
- Allow individual selection and deselection.
- Allow bulk selection and deselection by category.
- Provide Select All and Deselect All controls.

### Campaign Creatures

- Display Creatures currently included in this Campaign.
- Allow individual removal.
- Allow bulk removal.
- Display the total number of included Creatures.
- Support searching and filtering.

Provide clear visual feedback showing selected Creatures.

Bulk actions must clearly communicate whether they affect filtered
results or the entire catalog.

Unlike Races, Creatures do not require a separate Playable
Creatures selection panel at this time.

## 4. Creature Preview

Allow the G.O.D. to inspect a Creature before including it.

Where existing data is available, display:

- Name
- Artwork or sprite
- Classification and family
- Size
- Description
- Relevant statistics
- Abilities
- Existing variants or forms

Reuse existing Creature information and preview components.

Do not require the G.O.D. to leave Campaign administration to
understand what they are selecting.

## 5. Campaign Availability Rules

Creature availability must be stored independently per Campaign.

Changing one Campaign must never change another Campaign or
modify the original Creature definition.

Campaign inclusion controls which Creature definitions are
available for new use throughout that Campaign.

Apply these restrictions to all applicable existing workflows:

- Session preparation
- NPCs & Creatures
- Creature NPC creation
- Scene preparation
- Encounter creation and editing
- Encounter Creature selection
- Live Creature placement
- Active Session Creature additions
- Random Encounter generation
- Summoning and Creature-generating abilities
- Adventure and Scenario preparation
- Other workflows that introduce new Creature instances

Where a listed workflow has not yet been implemented, establish
the shared availability service for its future integration.
Do not independently build unrelated future systems.

Enforce availability on the server as well as in the interface.

Direct action submissions must not bypass Campaign restrictions.

## 6. Existing Data and Historical Integrity

Disabling a Creature must NEVER automatically:

- Delete its master definition.
- Delete existing Creature NPCs.
- Delete existing Encounter participants.
- Remove Creatures already placed on a map.
- Destroy saved Creature states.
- Modify completed Sessions.
- Corrupt historical records.
- Interrupt an active Encounter.

Existing instances must remain functional and manageable.

If a Creature being excluded is already in use, clearly notify
the G.O.D. and explain that existing instances will be preserved
while new instances will be restricted.

Re-enabling a Creature must restore its availability without
duplicating existing records.

## 7. Database and Migration

Follow the existing Campaign Race association pattern where
appropriate.

Use references to Creature definitions instead of duplicating
master Creature records.

Provide a safe, idempotent migration compatible with the existing
installer and automatic migration workflow.

Existing Campaigns must retain their current effective Creature
availability following migration.

Do not accidentally leave existing Campaigns with empty Creature
catalogs.

New Campaigns should initially have all authorized Creatures
selected, with the G.O.D. free to customize that selection.

An explicitly empty selection must remain empty after saving
and reopening.

Newly published Creature definitions must not silently override
an existing Campaign's saved selection.

Preserve all existing Campaign, World, Character, Session,
Encounter and Creature data.

## 8. Permissions and Catalog Ownership

Respect existing Campaign management permissions and catalog
visibility rules.

Only authorized Campaign managers may modify availability.

Campaign inclusion must never grant unauthorized access to
another creator's private Creature definitions.

Handle archived, unavailable and previously included definitions
without breaking existing references.

## 9. Integration With Current Work

Any Creature selection, placement, NPC or Encounter functionality
being implemented during your current pass must consume this
shared Campaign availability system.

Avoid implementing unrestricted Creature selectors that will
immediately require replacement.

Campaign availability and individual Creature placement are
separate responsibilities.

Including a Creature in a Campaign does not automatically spawn
it, create an NPC, start combat or create an Encounter.

Do not require an Encounter simply to determine which Creatures
are available to the Campaign.

## 10. Required Verification

Demonstrate and test:

- Creating a Campaign with all Creatures.
- Creating a Campaign with selected Creatures.
- Creating a Campaign with zero Creatures.
- Editing and reopening saved selections.
- Individual selection and removal.
- Category and bulk selection.
- Searching and filtering.
- Creature previews.
- Independent selections across two Campaigns.
- Official and authorized custom Creatures.
- Excluded Creatures disappearing from applicable selectors.
- Server-side rejection of unauthorized Creature additions.
- Excluding a Creature already in use.
- Preservation of existing Creature instances and history.
- Re-enabling previously excluded Creatures.
- Migration of existing Campaigns.
- Correct behavior after installer and application restart.
- Existing Race and Skill selection regression coverage.

Perform meaningful browser verification of the actual Campaign
creation, administration and Creature selection workflows.

## 11. Completion Report

Include this supplement in the current pass completion report.

Identify:

- Components and services reused.
- Database and migration changes.
- Campaign workflows integrated.
- Existing data preservation results.
- Tests executed and actual results.
- Browser verification results.
- Remaining integration points for future functionality.
- Any deviations or unresolved limitations.
- Commit and push information.

Do not mark this supplement complete based solely on the
Campaign Settings interface appearing functional.

Verify that the saved Creature selection actually governs
applicable Campaign gameplay workflows.

Continue the remainder of the current assigned pass.