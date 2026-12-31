# SERRIAN TIDE — PASS 10A SUPPLEMENT
# PIXIJS INTEGRATION AND GRAPHICAL ENGINE FOUNDATION

Repository: Revty79/serrian-tide-website

EXECUTION AUTHORIZATION

This supplement extends the previously assigned Pass 10A
sprite rendering and movement correction.

Preserve all existing Pass 10 and Pass 10A requirements.

Do not interrupt active verification or discard completed work.

The owner authorizes integration of PixiJS as a dedicated
graphical rendering layer within the existing Tabletop.

Ember has already developed and independently tested an
initial integration prototype.

================================================================
1. EXISTING PROTOTYPE — INSPECT BEFORE IMPLEMENTING
================================================================

Repository branch:

codex/tabletop-pixi-pilot

Prototype commit:

e9255aec14de4adce421efa3eae575d0bea70686

Original baseline:

61add47a1c70fc4b86e084ad6005794f5a22044f

Fetch and inspect the prototype branch.

Compare its implementation against your current working tree,
including any completed or ongoing Pass 10A corrections.

Do not blindly merge or overwrite newer functionality.

Reuse the verified implementation wherever appropriate.
Reconcile differences deliberately.

Do not independently rebuild functionality that is already
correctly implemented in the prototype or your working tree.

The prototype includes:

- PixiJS 8.24.0
- Commercial MIT license notice
- Dedicated character rendering stage
- Persistent character rendering identities
- Movement-driven animation
- Basic movement interpolation
- Asynchronous artwork replacement
- Visibility-aware removal
- Reduced-motion support
- Browser rendering regression tests

Review these files:

package.json
package-lock.json
public/licenses/pixi.js.txt
scripts/tabletop-pixi-browser.mjs
src/features/tabletop-map/board.tsx
src/features/tabletop-map/board.css
src/features/tabletop-map/sprite-layer.tsx
src/features/tabletop-map/sprite-stage.ts

The prototype is a tested starting point.

It is not a completed full-game qualification.

================================================================
2. PRESERVE EXISTING ARCHITECTURE
================================================================

The website currently uses Phaser for its existing map
rendering infrastructure.

Preserve that functionality.

Integrate PixiJS as the dedicated character and dynamic
visual rendering layer.

Maintain a single coordinated camera, coordinate system,
zoom scale and visual alignment.

Avoid duplicate game loops, conflicting input handlers,
unnecessary GPU contexts and redundant rendering.

Evaluate the prototype's CanvasRenderer implementation
against appropriate alternative PixiJS renderer configurations
using actual performance measurements.

Prefer the implementation that provides reliable performance
on ordinary computers and integrated graphics.

Do not introduce Godot.

Do not replace Next.js.
Do not rebuild Atlas.
Do not rewrite game mechanics.
Do not create another independent Tabletop.
Do not alter authoritative movement or combat calculations.

================================================================
3. COMPLETE PASS 10A REQUIREMENTS
================================================================

All requirements from the original Pass 10A assignment
remain active.

The prototype addresses persistent rendering and basic
movement behavior but still consumes the existing server's
limited three-frame composed artwork format.

Extend the existing artwork composition and delivery system
to support richer animation where available.

Support:

- Eight-frame directional walking
- Five-frame directional idle
- Existing shorter animation sequences
- Artwork-defined playback timing
- Directional changes
- Equipped artwork
- Character customization
- Existing modular artwork
- Existing saved character appearances
- Compatible racial default artwork

Preserve actual native artwork frame counts.

Do not artificially manufacture missing frames.

Preserve the existing server-side protection of original
artwork, equipment information and private assets.

Complete smooth movement for all legal movement directions,
including diagonals, using authorized movement information.

Verify continuous movement over multiple cells.

Avoid snapping, incorrect shortcuts, animation resets,
sliding after stopping and repeated fallback markers.

Preserve authoritative movement interruptions and corrections.

================================================================
4. ESTABLISH A REUSABLE RENDERING FOUNDATION
================================================================

Organize the PixiJS integration so future graphical features
can be implemented without rewriting the renderer.

Provide clear extension points for:

- Player characters
- NPCs
- Creatures
- Equipment layers
- Idle and movement animation
- Attack animation
- Spell effects
- Environmental animation
- Weather
- Lighting
- Particle effects
- Floating combat indicators
- Selection indicators
- Status effects
- Interactive environmental objects

This assignment establishes the architecture necessary for
future visual effects.

Do not expand the current pass into implementing every future
effect.

Prioritize complete, polished character movement and rendering.

Keep rendering concerns separate from authoritative rules,
database services, combat resolution and network commands.

================================================================
5. SECURITY AND VISIBILITY
================================================================

Preserve all existing authorization protections.

Specifically audit:

- Character artwork authorization
- Equipment artwork authorization
- Visibility changes
- Fog of war
- G.O.D. preview
- Player-specific visibility
- Scene transitions
- Revoked artwork
- Membership removal
- Stale asynchronous responses
- Cached image lifetime
- Temporary artwork URLs
- Browser memory cleanup

Never allow retained artwork to reveal a concealed actor
or revoked content.

Never expose protected source sprite sheets merely to make
animation easier.

Ensure the renderer cannot expose movement through hidden
terrain or provide unauthorized player information.

================================================================
6. PERFORMANCE AND COMPATIBILITY
================================================================

Measure performance against the existing renderer.

Test representative conditions including:

- One player
- Four players
- Twelve players
- Additional NPCs and creatures
- Simultaneous movement
- Camera scrolling
- Multiple zoom levels
- Large maps
- Slow image delivery
- Rapid directional changes
- Extended sessions
- Integrated graphics
- Reduced-motion preferences

Target smooth 60 FPS rendering where hardware permits.

Maintain a usable experience on lower-powered devices.

Measure:

- Frame times
- Memory consumption
- Asset requests
- Repeated sprite composition
- Network traffic
- Renderer initialization
- Scene transition cleanup
- Additional JavaScript bundle size

Load PixiJS only where required.

Ordinary website pages must not unnecessarily initialize the
Tabletop graphical engine.

Resolve significant performance regressions before acceptance.

================================================================
7. REQUIRED TESTING
================================================================

Run and inspect the existing prototype browser tests.

Install dependencies through the established repository
workflow.

Run:

node scripts/tabletop-pixi-browser.mjs

Also run the extended movement test with PIXI_SOAK=1.

The initial independent prototype validation recorded:

- 30 seconds continuous movement
- 1,778 visual samples
- 94 position changes
- No unintended fallback marker
- Twelve simultaneous rendered test actors
- Correct removal and denied artwork behavior

These are isolated browser results using synthetic artwork.

Independently reproduce these checks and expand testing
against the real application.

Use actual saved character sprites, equipment and authorized
multiplayer sessions in disposable test environments.

Verify:

- Character registration and appearance saving
- Realms to Tabletop appearance continuity
- Exploration movement
- Initiative movement
- Simultaneous multiplayer movement
- Equipment changes
- Visibility transitions
- Combat interruptions
- Reconnection
- Scene changes
- Map transitions
- Continuous directional animation
- Network delays
- Permission changes

Capture actual visual evidence of the completed system.

A successful build or a mounted canvas is insufficient.

Demonstrate that characters visibly move and animate correctly.

Run relevant existing regression suites, type checking,
linting, production build and established release qualification.

================================================================
8. PORTABILITY AND DATA PROTECTION
================================================================

This implementation will later be incorporated into another
compatible Serrian Tide website.

Keep the rendering implementation modular and portable.

Preserve existing database migration history.
Preserve all existing character and artwork data.
Preserve existing campaigns, Worlds, maps and sessions.

Do not modify the separate Claude repository.

Do not introduce dependency on that repository.

Retain the PixiJS MIT license and required notices.

Do not introduce paid graphical services, subscription
dependencies or commercially restricted rendering components.

Do not deploy to shared DEV or Production.

================================================================
9. COMPLETION REPORT
================================================================

Complete the integration and corrections autonomously.

Commit and push through the established development workflow.

Report:

1. Prototype components retained.
2. Prototype components corrected or replaced.
3. Final rendering architecture.
4. Phaser and PixiJS responsibilities.
5. Actual supported animation capabilities.
6. Existing artwork limitations.
7. Confirmed flickering correction.
8. Movement interpolation behavior.
9. Multiplayer results.
10. Performance comparison.
11. Security and visibility results.
12. Browser evidence locations.
13. Test counts and actual results.
14. Remaining limitations.
15. Commit hashes.
16. Integration instructions for the separate website build.

Update the Tabletop development documentation and status
register.

Stop after completing Pass 10A and this supplement.

Await owner review before beginning Pass 11.