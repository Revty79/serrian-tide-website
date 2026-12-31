# Serrian Tide Tabletop rebuild · Major Pass 1 of 16

**Traditional play** · [Owner walkthrough](pass-10-playtest.md) · [Functional reference](pass-10-reference.md) · [Live actors](pass-10-rendering.md) · [Qualification record](pass-10-register.md). This page preserves the historical baseline. Current scope is tracked in [STATUS](STATUS.md).

**Earlier direction** · [Owner continuation](continuation-05-06.md) · [Rulings](../../rules/tabletop-continuation.md) · [Progress](STATUS.md). The earlier questions and authorization limits below describe the baseline before the five decisions. Complete isolated 5 and mapped 6 only. Live combat remains closed.

**Earlier work** · [Progress and release checkpoints](STATUS.md) · [Owner's overnight assignment](overnight-04-05-06a.md) · [Pass 2](workspace.md) · [Pass 3](preparation.md) · [Pass 4](live-table.md) · [Isolated Pass 5](simulator.md) · [Pass 6A review](atlas-preview-audit.md). The December 29, 2026 schedule in [§20.6 and §25](../../design/tabletop/serrian-tide-tabletop-master-plan-v2.md#206-current-implementation-passes) controls later numbering. Earlier records below are historical.

Audit baseline on synchronized `main` at `9300eb137d15a48a3b094252351aac17513fa04b` following the [final Atlas corrections](../../operations/atlas-v2-flexible.md). This is an architectural review and test foundation for owner and independent assessment. No new live gameplay, schema, commercial terms or deployment. No Pass 2 authorization.

**Recommendation.** Build the workspace around Convergence and the existing transactions. Preserve working mapless play. The largest gaps are an approved Player-safe historical map reader, authoritative per-Character placement, durable scoped synchronization and reconciled combat rules. The database already permits separate active Scenes. Replacing the Campaign, Character, inventory or chat systems would lose working safeguards.

| Question | Record |
|---|---|
| What works, where, who can use it and what needs a test? | [Capability inventory](inventory.md) |
| Which previous rules, implementations and contradictions matter? | [Combat reconciliation](combat.md) |
| Where should automation wait and who decides? | [Ruling register and three modes](rulings.md) |
| Which version of a map may be displayed? | [Read-only Atlas contract](atlas.md) |
| How can players explore separately and recover after interruption? | [Multiplayer and split parties](multiplayer.md) |
| Which service owns each fact and how is it preserved? | [Ownership and migration](ownership.md) |
| When can implementation start and how will adventures reuse it? | [Pass dependencies, decisions and Blueprints](roadmap.md) |
| What was exercised and what failed? | [Verification and regression baseline](verification.md) |

## Current execution path

1. `src/app/access/page.tsx` and `src/app/convergence` lead to mode-specific routes. `features/convergence/foundation-service.ts` derives identity, eligible Campaigns and Character selection from the session, roles and database. Never trust serialized UI state or a route parameter as a grant.
2. G.O.D. Prepare and Run Active share `app/convergence/god/workspace-page.tsx` and existing `app/heavens/tabletop` actions. Session prep, scenes, placement, encounters, rolls, checks, shop visits, source requests and closeout have distinct readers. Preparation can retain a combat plan without executing it. Owner and active-state constraints still apply at mutation.
3. `app/convergence/play/page.tsx` binds Player state through `features/tabletop-operations/player-tabletop-console-service.ts`, scoped services and existing Realms components. Character, history and participant projections differ from owner views. `app/convergence/communication/page.tsx` resolves Campaign-only room access. Commons owns global and direct rooms.
4. Server actions call domain services inside PostgreSQL transactions. Publish scope-limited refresh hints on commit. The browser rereads its permitted state. Preserve session revocation, noncombat guards, exact selectors and request identities even if UI wrappers change.
5. Retired screens are evidence. Keep all current denial paths and historical read filters. Do not drive the simulator through old action exports, assume shared authorization from the menu or build a second Character store.

## Recommended Player architecture

Use the selected Character as context. After admission make the playable map dominant when a qualified map exists. Support mapless Sessions, waiting and historical records independently. Put portrait, compact Health/Mana, relevant conditions, location and party status beside play. Keep contextual interactions and a customizable action bar near the map. Offer collapsible Campaign communication, expandable activity, inventory, sheet, skills, spells, abilities, equipment, journal and settings. Preserve existing Roll, request, Shop and history work while panels open. Do not design a second set of resource editors.

Keep G.O.D. preparation separate from running the adventure. Provide an overview of occupied locations, pending decisions, authorized inspection and independent focus. Preserve player-safe previews and distinguish a private note, a published statement and a mechanical action. Maintain meaningful labels, keyboard traversal, focus return, reduced motion, touch targets, narrow layouts, browser Back, visible save status and recoverable drafts.

| Boundary | Future responsibility |
|---|---|
| Client intent | Translate WASD, arrows, touch and click-to-move to bounded direction/path requests. Suppress held movement while typing, in dialogs, on blur or loss of control. Never submit arbitrary destination truth. |
| Presentation | Follow or unlock the camera locally. Zoom, interpolation, reduced animation and optional prediction are device preferences. Reconcile to accepted position, including blocked paths and authoritative facing. |
| Renderer | Reuse `features/map-rendering` camera, bounded windows and layers. Draw authorized sprites and transient effects separately. Pin image and sprite versions. Cull outside the viewport and measure ordinary hardware before assuming GPU capacity. |
| Authority | Validate controller, applicable Character state, origin revision, path length, world bounds, geometry, passability, collisions, transitions, pause and applicable rules. Free exploration never spends combat Initiative. Do not infer speed from sprite frames. |
| Persistence and sync | Persist accepted segment, origin, destination/progress and revision at meaningful boundaries, including interruptions, interaction, transfer, disconnect and checkpoint. Cap outstanding intent. Interpolate remote poses locally between ordered updates. Never write each animation frame. |
| Character and equipment | Consume the authoritative saved body, current Form, exact equipped copies and appearance pins. Use authorized projection per viewer. Keep selection, animation and camera outside Character save. |

`features/appearances/sprite-artwork.ts` provides four/eight-direction standards, idle and move clips, locomotion families and direction-dependent layer order. `sprite-appearance.ts` supports complete and modular references with collection and asset versions, forms and slots. An equipment illustration does not establish a valid wearable layer. Match body family, registration and direction. Never infer anatomy from a filename or reveal a private item ID through its sprite URL. A missing visual must have a safe visible explanation without changing ownership or inventing art. Existing authoring/preview evidence is distinct from equipped multiplayer rendering.

No speculative runtime DTO or new gameplay layer was added. Existing `AtlasReadModel`, `MapDocument`, `MapRenderReader`, `SpriteAppearance`, `InitiativeEngineState`, `TabletopInvalidation` and scoped transaction inputs are the concrete starting points. Introduce new interfaces only with an approved caller, server validation and persistence tests.
