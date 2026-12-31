# SERRIAN TIDE — TABLETOP PASS 10A
# LIVE SPRITE RENDERING AND MOVEMENT CORRECTION

Repository: Revty79/serrian-tide-website

EXECUTION AUTHORIZATION

This is a supplemental correction to the current Tabletop Pass 10.

If Pass 10 is currently running, do not interrupt or discard
existing work. Incorporate this correction at an appropriate
checkpoint or execute immediately following Pass 10.

If Pass 10 is already complete, proceed with this correction.

Do not begin Pass 11 until this correction is complete.

Work exclusively within this repository.

Do not modify, synchronize with, or depend upon the separate
Claude website repository.

This implementation must remain portable so that another
development branch can incorporate the completed gameplay
improvements later.

================================================================
1. OWNER-REPORTED GAMEPLAY DEFECT
================================================================

The owner has personally tested the live Tabletop.

A character without a saved sprite displayed a circular marker
containing the character's first initial.

After saving a character sprite, the correct artwork appeared.

However, while moving the character, the display repeatedly
alternated between the actual character sprite and the default
letter marker.

The walking animation was also visually poor.

This is a confirmed owner-observed gameplay defect.

The objective is a smooth, persistent, animated character
experience comparable to a polished classic top-down pixel RPG.

================================================================
2. INVESTIGATE THE EXISTING IMPLEMENTATION
================================================================

Inspect the complete rendering and movement lifecycle before
changing the implementation.

Relevant starting points include:

src/features/tabletop-map/board.tsx
src/features/tabletop-map/board.css
src/features/tabletop-map/read.ts
src/features/tabletop-map/costume.ts
src/features/tabletop-map/roaming.tsx
src/features/appearances/sprite-appearance.ts

Also inspect all related:

- Movement commands
- Server snapshots
- Multiplayer refreshes
- Visibility calculations
- Appearance revisions
- Sprite composition
- Image delivery
- Equipment overlays
- Directional artwork
- React component lifecycle
- Pixel rendering utilities
- Animation metadata
- Existing artwork import formats

The current published implementation appears to recreate the
Portrait component when the sprite URL changes.

The Portrait component initially considers the image unusable
and displays the fallback initial until loading completes.

The sprite URL includes changing visibility proof information,
facing information and appearance revisions.

The current CSS also appears to initiate a short animation when
an image is mounted, rather than continuously animating from an
authoritative movement state.

Treat these findings as investigation leads.

Verify the actual causes, including any additional causes,
against the current working tree.

Record the findings before and after correction.

================================================================
3. PERSISTENT SPRITE RENDERING
================================================================

Once a valid character sprite is successfully displayed,
ordinary movement must never cause that character to revert
to a letter marker.

Implement stable character rendering identities.

Do not recreate the complete character rendering component
simply because its image URL or visibility proof changes.

Separate the following concepts:

- Character identity
- Current authorized visibility
- Appearance identity
- Equipment appearance revision
- Facing direction
- Animation state
- Image loading state
- Current rendered frame
- Position

When authorized replacement artwork is required:

1. Retain the existing authorized visual representation when
   permitted by current visibility and artwork permissions.
2. Load and decode replacement artwork independently.
3. Switch to the replacement atomically when ready.
4. Prevent outdated asynchronous responses from replacing
   newer artwork.

Never display a blank frame or letter marker during normal
movement when valid authorized artwork is already available.

Handle failed image loads gracefully.

Preserve all existing security, visibility, membership,
protected artwork and permission checks.

If a character becomes concealed, disappears from authorized
visibility, loses access to protected artwork, or is removed
from a scene, immediately remove any representation that is
no longer permitted.

Do not solve flickering by bypassing authorization,
extending access to revoked artwork, exposing source sprite
sheets, or disabling visibility verification.

================================================================
4. PROPER ANIMATION ENGINE
================================================================

Replace image-load-triggered movement animation with a
movement-driven animation system.

Animation must reflect what the character is actually doing.

Support:

- Idle
- Walking
- Directional facing
- Stopping
- Direction changes
- Interrupted movement
- Resuming movement

Use a reliable time-based animation mechanism such as a shared
requestAnimationFrame scheduler or an equivalent efficient
implementation.

Animation playback must not depend on:

- Network response timing
- Image loading completion
- React rerenders
- Polling frequency
- Server snapshot replacement frequency

Use artwork metadata and the actual number of available frames.

The intended artwork capability is:

- Up to and including eight walking frames per direction
- Up to and including five idle frames per direction
- Additional frame counts where supported by existing artwork

Do not artificially restrict richer existing sprite sheets
to two walking frames and one idle frame.

Inspect the current artwork contracts first.

Where existing artwork contains fewer frames, preserve and
use those frames appropriately.

Do not manufacture missing artwork through stretching,
distortion, artificial morphing or unrelated replacement images.

Preserve compatibility with all existing saved sprites.

If the existing import, composition or delivery architecture
prevents full animation playback, extend it in a backward-
compatible manner.

Report any artwork limitations separately from engine
limitations.

================================================================
5. SMOOTH CHARACTER MOVEMENT
================================================================

Inspect whether the current implementation visually teleports
characters between grid positions.

Where necessary, implement smooth visual interpolation between
valid movement positions.

Requirements:

- Characters travel visibly between adjacent positions.
- Walking animations continue throughout movement.
- Walking stops when movement stops.
- Characters settle into the correct idle appearance.
- Direction changes do not introduce flickering.
- Consecutive movement commands do not restart the character
  in a visually unnatural manner.
- Rapid direction changes remain responsive.
- Movement interruptions stop at the correct authorized point.
- Different terrain and movement speeds remain consistent with
  existing rules.
- Character movement remains visually stable during camera
  scrolling and zoom changes.

Preserve all existing authoritative game mechanics.

Visual interpolation must never:

- Grant additional movement
- Change movement costs
- Modify initiative timing
- Bypass collision rules
- Reveal concealed terrain
- Permit unauthorized movement
- Move a character through a wall
- Continue past an interrupted movement step
- Alter server-authoritative positions
- Invent intermediate paths through unknown terrain

Distinguish ordinary movement from intentional teleportation,
scene transitions, map changes and authoritative corrections.

Do not animate a teleport across intervening map squares.

================================================================
6. EQUIPMENT AND CHARACTER APPEARANCE
================================================================

Maintain complete compatibility with existing character
appearance customization.

Verify that compatible equipment artwork remains synchronized
with the underlying character animation.

This includes existing supported:

- Body artwork
- Hair
- Clothing
- Armor
- Weapons
- Shields
- Accessories
- Other appearance layers

All layers must use the correct facing, registration points,
animation frame and rendering order.

Prevent equipment from visually separating from the character,
lagging behind movement or flickering independently.

Changing equipped items must update the visible appearance
without unnecessarily resetting movement or showing a letter.

Inspect existing alternate-form support and document its
current capabilities and limitations.

Do not invent new transformation mechanics during this pass.

================================================================
7. DEFAULT SPRITES AND FALLBACK BEHAVIOR
================================================================

Inspect how characters acquire their initial appearance.

Where an existing compatible racial default is available,
allow the character to display that default when no customized
sprite has been saved.

Respect existing character customization and artwork rights.

Do not overwrite saved appearances.

Do not permanently mutate legacy character records merely
because they were viewed or entered a session.

Retain the letter marker as a genuine final fallback for
characters with no usable authorized artwork.

Distinguish between:

- Character has no artwork
- Artwork is loading
- Replacement artwork is loading
- Artwork failed to load
- Artwork is no longer authorized
- Character is no longer visible

These conditions must not all produce identical behavior.

================================================================
8. MULTIPLAYER CONSISTENCY
================================================================

Verify the correction from both the controlling player's
perspective and other authorized participants' perspectives.

Test:

- G.O.D. observing players
- Players observing themselves
- Players observing other players
- Multiple characters moving simultaneously
- Characters crossing paths
- Characters entering and leaving visibility
- Characters changing direction
- Equipment changes during a session
- Browser refresh
- Disconnection and reconnection
- Delayed server responses
- Out-of-order image responses
- Scene changes
- Map transitions
- Exploration movement
- Initiative movement
- Movement interrupted by combat or existing game effects

Remote characters should animate smoothly using authorized
movement information.

Never reveal hidden positions or movement routes through
interpolation.

================================================================
9. PERFORMANCE
================================================================

Maintain the lightweight CPU-friendly pixel-art direction.

Avoid:

- Downloading complete replacement artwork every movement tick
  when unnecessary.
- Rebuilding every character when one character moves.
- Repeatedly composing identical authorized artwork.
- Creating independent uncontrolled animation loops.
- Unbounded image caches.
- Continuous rendering of unnecessary off-screen content.
- Memory leaks after scene transitions.
- Blurry pixel-art scaling.

Use bounded, authorization-aware caching where appropriate.

Preserve pixelated rendering and crisp artwork.

Respect reduced-motion preferences.

Test representative multiplayer loads up to our intended
12-participant session size, with additional visible NPCs
and creatures where applicable.

Record measurable performance before and after correction.

================================================================
10. REQUIRED BROWSER AND VISUAL VALIDATION
================================================================

Automated unit tests alone are insufficient.

Use real browser testing with actual compatible character
artwork and a disposable environment.

At minimum demonstrate:

A. A saved character standing idle.

B. The character walking continuously in every supported
   direction.

C. Rapid repeated movement and direction changes.

D. Movement lasting at least 30 continuous seconds without
   a single unintended fallback initial.

E. Movement with artificially delayed image responses.

F. A second authenticated participant observing the same
   movement.

G. Equipment remaining synchronized while walking.

H. Correct appearance after stopping.

I. Correct appearance after refresh and reconnection.

J. Correct concealment and reveal behavior.

K. Appearance changes during image loading.

L. A character with no custom sprite but an available
   racial default.

M. A character with genuinely unavailable artwork.

N. Correct movement in both Exploration and Initiative.

O. Correct behavior at several supported map zoom levels.

Instrument the browser to detect unintended fallback marker
visibility during movement.

Verify actual rendered frames and visible behavior rather
than merely checking that an image element exists.

Capture a short video or equivalent sequential visual evidence
of the completed walking and direction-change behavior.

Where practical, retain before-and-after evidence.

================================================================
11. DATA AND DEVELOPMENT SAFETY
================================================================

Preserve:

- All existing characters
- Saved appearances
- Uploaded artwork
- Equipment assignments
- Existing sprite sheets
- Campaign records
- World and Atlas records
- Session state
- Combat rules
- Movement costs
- Permission boundaries
- Current migration history

Prefer solutions that do not require a database migration.

If a migration is genuinely required, make it additive,
backward compatible and independently reversible through the
established recovery procedures.

Do not perform destructive cleanup.
Do not rebuild Atlas.
Do not redesign the character builder.
Do not introduce unrelated commercial functionality.
Do not reactivate retired combat systems.
Do not modify the separate Claude repository.
Do not deploy to shared DEV or Production.

================================================================
12. COMPLETION AND HANDOFF
================================================================

Run all relevant existing test suites, new regression tests,
type checks, linting, production build and applicable release
validation under the established repository procedures.

Correct failures associated with this work.

Commit and push completed changes to the established working
branch using the existing project workflow.

Keep gameplay changes logically organized and separable from
unrelated work to simplify later integration.

Provide a completion report containing:

1. Original defect causes.
2. Exact implementation changes.
3. Before-and-after rendering behavior.
4. Supported animation states and frame counts.
5. Existing artwork limitations.
6. Movement interpolation behavior.
7. Multiplayer verification results.
8. Visibility and permission verification.
9. Performance measurements.
10. Actual test counts and results.
11. Browser visual evidence locations.
12. Database changes, if any.
13. Remaining limitations.
14. Commit hashes and pushed branch.
15. Files and dependencies required to integrate this
    correction into another compatible website build.

Do not claim smooth animation merely because tests pass.

The owner must be able to visually confirm continuous,
responsive, attractive pixel-art movement.

Stop after completing this correction and its verification.
Await owner review before beginning Pass 11.