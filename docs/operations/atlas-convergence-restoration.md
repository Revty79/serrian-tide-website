# Atlas retirement and Convergence restoration

Owner assignment: 1 December 2026. Six ordered passes on `main`, with a separate tested commit/push per pass. This report records source findings and actual results; a planned change is not a completed feature. The [permanent workflow](development-workflow.md) governs testing, publication and owner-controlled deployment.

## Baseline and preservation

Pass A source baseline: `7e577fb2ee9b153ba4b6463098c8877605b2eb0a`, clean local `main` equal to refreshed `origin/main`. All five Phase 0 commits are ancestors. Its qualified production image is `ghcr.io/revty79/serrian-tide-website@sha256:44e62695a439f98edc687666a5387c966d937846027f7d0e5bf379c48c3f1509`; its four exact-main workflows and signature were verified in the previous assignment. The owner's currently deployed homeserver commit is not independently available here; no server access is authorized.

The current loopback DEV target was positively identified from private configuration as `serrian_tide_dev` on PostgreSQL port 5432. A repeatable-read transaction with `transaction_read_only=on` found 168 applied migration rows, zero Worlds, Sessions, Scenes, Encounters, Initiative records, declarations and Session Rolls, and two messages. These are pre-change observations of this target, not evidence of deletion, a selected backup, or the homeserver's contents. Existing historical behavior must therefore be exercised with disposable fixtures. No owner data was written, restored or migrated.

No schema change is planned. Existing source, schema, assets, numerical terrain, recovery drafts, source-rights records, identity/version references and immutable gameplay history must remain available. Git is not a paired database/private-storage backup. The owner has not identified the precise pre-Earth backup for this assignment; its compatibility remains unverified.

## Pass A — source and association audit

**PASS: source inventory and preservation plan completed.** The compiler-backed inventory resolves shared/spread schema columns and records 218 relevant World/location/Shop tables with 2,111 fields, all 64 Worlds HTTP route modules, 40 relevant Server Action modules and 54 Tabletop service modules. See the complete [machine-readable source and association inventory](../architecture/atlas-convergence-source-inventory.json), pinned to the baseline rather than live owner content. It includes each schema path, source line, field definition, explicit foreign key, API method, action export and service export. The inventory is an inspection aid, not a duplicate schema or runtime.

Validation: source extraction completed; inherited common fields were checked against the resolved `world` definition; all discovered Worlds handlers use the central `worldRequest` wrapper. Documentation paths and staged scope are reviewed before committing. Documentation-only audit does not require repeating application builds/tests. Mandatory automated gates remain required for the final assignment release.

### Atlas interface and operation inventory

| Surface | Current implementation | Retirement/preservation boundary |
| --- | --- | --- |
| World information route | `src/app/worlds/[worldId]/page.tsx` authenticates, normalizes queries, authorizes World and projects protected content | Keep all permission and narrative processing. The Atlas tab must render a placeholder for every query variant. |
| Native Atlas editor | `world-workspace.tsx` mounts `TerrainWorkspace` from `terrain-editor.tsx` for `?tab=atlas`; native map/history/recovery, dedicated tools, source selection, raster/style/artwork/label/hydrology/region tools are descendants | Remove the active import/mount; preserve the complete implementation unmounted. No terrain generation or recovery acceptance. |
| Legacy path | `/worlds/[worldId]/atlas/[[...path]]` currently guards and redirects to the information workspace | Keep a server-only permission-checked return to the retired Atlas destination. Nested paths and query selectors cannot select an old renderer. |
| Record discovery | `world-atlas-discovery-client.tsx`, `world-atlas-context-client.tsx`; History/lore/Town links, related maps, historical context and return links | Preserve identity lookup/read privacy. Clearly label Atlas as Coming Soon; links must resolve to the placeholder. |
| Town/Shop information | `world-town-workspace.tsx` reexports the separate `town-shop-library.tsx`; canonical Town, Shop, NPC and Place management also exists in Heavens | Keep active record-management interfaces. Do not confuse these records with map geometry or duplicate them in Convergence. |
| Existing retired APIs | `atlas/**`, `geography/**`, `elevation`, `land-cover` already return unavailable through `isMapOnlyWorldsApi` | Preserve their existing retirement; do not reactivate them. |
| Native authoring APIs | `terrain/**`, native `atlas-history/**`, `town-maps`, `building-floors`, `underground`, `templates`, `crafts`, Atlas `assets` authoring | Fence exclusive mutating/running operations in the authenticated central HTTP boundary before body/service execution. Preserve authorized retained readers, protected image transport, references and backup capabilities. |
| Historical native dispatch | `http.ts` dispatches a request containing `historicalAtlas` to `native-map-history-api.ts`, including through shared endpoint paths | Explicitly fence mutating native dispatch; query parameters cannot bypass retirement. Retain authorized historical readers. |
| Shared APIs | World shell, History, chronology, calendars, timelines, Peoples, lore links, Campaign contexts, access/invitations, Towns/business, source-rights registry and discovery | Keep original guards, ordinary/protected projection, editing fence, concurrency, versions and data. Do not apply a blanket Worlds shutdown. |
| Background work | Terrain generation/refinement/transfer is invoked by authoring requests and retained worker/preview implementations; no standalone combat scheduler was found in the service inventory | Retire request execution and editor mounting. Start no authoring worker, transfer, simulator or automatic scheduling. Preserve source, resource bounds and recovery files. |

All 64 route modules and their methods/imports are listed in the inventory; all currently share `worldRequest`. A stale native mutation must fail before its exclusive service runs. Shared narrative writes must still enforce authentication, same-origin, parent World permission, read-only preview, editor authority and protected response projection.

### Preserved map association inventory

The JSON appendix lists every resolved field and explicit schema reference, including shared common columns. The following identifies the semantic families for a future 2D Atlas; it authorizes no conversion or new relationship.

| Family | Existing identities/associations and future integration points |
| --- | --- |
| World and authority | `world`: exact World ID, owner, narrative fields, revision/timestamps/archive; collaboration invitations/participants/scopes/protected-content policy, editor leases/fences and access audit. Preserve user/session/client bindings and permission epochs. |
| Time and narrative | `world_timeline`, era/entry/entry-era, chronology/calendar versions/adoptions/reforms, immutable history versions/heads; lore identity/version/head/period/geography/participant records; story sources/context; World/Campaign context and home. Preserve exact timeline/source version rather than replacing it with current text. |
| Original map and geography | `world_atlas_map`, feature/drawing/connection, geography surfaces/datasets/features/versions/heads/parts, map states/heads/objects/appearance, map connection history, territory boundaries/lore/history, milestone receipts and source-rights links. Retain stored scale, coordinates, period and publication/access metadata. |
| Native terrain and regions | `world_terrain`, `world_map_canvas`, immutable tile/version/raster/asset/head/view records; region hierarchy and footprints; parent/context map, terrain and source IDs; refinements/materials/transfers/shared-relief; labels, hydrology/environment and styles. Preserve numerical units, coordinate reference/wrap, dimensions, placement/pin versions and parent-child joins. |
| Towns, cities and places | `world_settlement_entity`/membership/profile/history, original settlement shapes; native `world_town_map`, `world_map_place`, `world_town_place`, residents/people links, Shop/location/offering tables. Keep Town/Place IDs separate from drawing feature/map IDs; retain exact source/context/placement revisions and optional map links. |
| Buildings, floors and interiors | Original `world_interior_floor/entity`/shape plus native `world_building_interior`, source, floor/version/operation. Preserve building-to-World and floor-to-building composite keys, numeric level/elevation, JSON design, map/source/context, native origin and immutable operation identity. |
| Underground | Original dungeon site/level/entity/shape and native underground site/level/connection/version/operation. Preserve source/destination endpoints, two-way direction, level/map/terrain and entrance/exit connections. No replacement geometry is inferred. |
| Ships/mobile structures | `world_craft`, deck/version/operation/placement/connection tables retain surface/deck identity, World/map/terrain, position/rotation, references and two-way/versioned connections. Creation/design execution is retired with Atlas; stored records/read authority remain. |
| Assets and publications | `atlas_asset/version/preference/usage/operation`, composition/version, World artwork/version and `atlas_source_rights/review/use/parent`; native component refs, native request/dependency and state asset pins. Retain exact asset/style revision and rights/access rather than silently substituting missing assets. |
| Existing tabletop locations | Session prepared Town/Shop, Scene Town/Shop/Place/NPC snapshots/visibility, Shop visits/memberships and commerce reference the existing integer Campaign Town/Shop/Character identities. These are descriptive, nonspatial workflows. They are not UUID World-map geometry. No new Scene-to-World-map FK, spatial placement, Scene type, or automatic UUID/integer bridge is invented. |

Map design JSON and its existing validators remain authoritative for embedded geometry, entrances, features and supported links. Missing assets/versions must remain unavailable, with retained references; absence does not authorize fabrication or clearing fields. Not every requested future concept has a dedicated field: use the inventory and actual codecs, not an assumed future pixel model.

### Original Tabletop functionality classification

1 = restore unchanged; 2 = restore with integration adjustments; 3 = preserve but temporarily disable; 4 = future Atlas; 5 = future combat architecture.

| Original functionality | Classification | Authoritative implementation and dependency finding |
| --- | --- | --- |
| Campaign selection/context/introduction | 2 | Phase 0 foundation limits G.O.D. choices to owned Campaigns and Players to current membership/owned Characters. Original `tabletop/actions.ts` also permits administrator inspection; preserve service authority but do not grant G.O.D. ownership from an entry choice. General management stays in Heavens. |
| Session metadata, ordering, date, private notes, roster and history | 2 | Existing `TabletopWorkspace`, Session actions/foundation/roster; adapt canonical navigation and Prepare/Run Active organization. Schema has title/sequence/planned date/G.O.D. notes; no separate invented description field. Creating/preparing must not activate. |
| Scene metadata, descriptive location, members, split party, lifecycle | 2 | `scene-workspace.tsx`, `scene-actions.ts`, membership/foundation services; no map prerequisite. Preserve one active Scene per Character, multiple Scenes per Session, parent locks and overlap refusals. Schema has description/G.O.D. notes/location label; no Scene-type column. |
| Encounter definitions, six types, participants, notes and history | 2 | Encounter actions/foundation and Encounter Library. Existing types: combat, social, exploration, chase, hazard, other. Expand the usable preparation adapter rather than opening `CombatRoute`, which the old Library used even for noncombat definitions. Keep combat definitions preparable and historical records unchanged. |
| Existing NPCs and Creature catalog quantities | 2 | Roster/Scene membership, Creature picker and `creature-spawn-service`. Current picker reads Initiative and can request late entry. Preparation adapter must never join/initialize Initiative; Creature copies use existing authoritative NPC creation and retry identity, not a new entity system. |
| Town/Shop/Place/NPC preparation and reveal | 2 | Existing location preparation/workspace/actions, location placement/public projection; preserves canonical record IDs and G.O.D.-only notes. No Atlas or coordinates required. |
| Explicit Session/Scene/noncombat Encounter start/resume/complete | 2 | Existing lifecycle actions, closeout readers and service locks. Reject combat lifecycle execution; preserve active/interrupted combat blockers rather than silently completing old records. Do not reset Character state. |
| Called Checks, High/Low and general Rolls | 1/2 | Existing Called Check controls/actions/service and Roll ledger/runtime, actor permissions, secret/table/private visibility, authoritative calculations and immutable result history. Route into Convergence and fence combat-linked execution inputs. |
| Shop visits, purchase/sale/approval and history | 1/2 | Existing Shop visit/commerce services and God/Player workspaces; same offering/item identity, stock, purse/accounting/approval rules, visibility, visit locks and audit. Reuse rather than reimplement commerce. |
| Noncombat Item/Spell source-use requests and decisions | 2 | Existing source-use queue/service and Item/Spell runtimes. Existing `assertNoncombat` currently treats every active Encounter as combat; separate actual combat from noncombat kinds without removing legitimate combat safety. No new effect formulas or action timings. |
| Character reference, health/Mana/effects, Items/equipment, Skills/Spells/Abilities | 1/2 | Existing Player console state reader and Character aggregate/components. Use `readPlayerTabletopState`, not `readPlayerTabletopRuntime`/combat console. Realms remains full management; retain reference access where execution depends on retired mechanics. |
| Session/Scene awards, progression and lifecycle history | 1/2 | Existing closeout award/session closeout services and fields, immutable ledgers; no new reward formula or persistent planned-reward field. Preserve blockers, prior awards and transactional integrity. |
| Campaign messaging, Commons and DMs | 1 | Preserve Phase 0 exact global/direct/campaign homes, IDs, content, memberships and server/SSE reauthorization. Link Campaign communication from all restored workspaces. |
| Live invalidation and reconnect | 2 | Existing `TabletopLiveRefresh` and `/api/tabletop/live` authenticate and refresh authorized projections; events do not carry private gameplay bodies. Adapt navigation/context and verify reconnect. |
| Atlas selection, map design, geometry, tactical placement/movement, map imports/exports and authoring assets | 3/4 | Preserve World data/source/readers, retire active authoring. No map required for the restored ordinary gameplay hierarchy. No spatial substitute or new renderer. |
| Initiative, attack/defense/reaction/declaration/effect-plan execution, automatic damage, combat movement/rounds/recovery/force-end | 3/5 | Preserve all services and records; fence every exported network execution entry, including mixed runtime-integration modules, Character encounter actions and `combat-screen` command/operation actions. Do not mount old runner or invoke execution on a read. |
| Combat definitions and historical outcomes | 2/3 | Authorized metadata/participants/ledger history may remain readable; no re-execution, synthetic completion, rewrite or automatic reward. Existing unfinished combat may legitimately block Scene/Session completion; explain and defer any new resolution policy. |
| Pure mechanical rules | 1 (preserve) | Dice, percentile, Skill/Attribute, health/Mana, damage/armor/Soak, Items, Spells/Abilities, conditions and Initiative calculations remain inspectable/reusable. Retirement is not a claim of canonical correctness for future combat. |

### Direct access and execution surface

Legacy `/heavens/tabletop`, `/realms/tabletop` and Character `/encounter` pages remain guarded redirects to `/access`; preserve their unmounted `legacy-page.tsx` sources. Canonical restoration belongs at `/convergence/god/prepare`, `/convergence/god/run-active` and `/convergence/play`, with the existing communication route. No role/query/old bookmark may mount `CombatRoute` or `TerrainWorkspace`.

The action inventory includes Heavens Initiative, declaration, effect-plan, defense, firearm, combat-state/recovery/XP, runtime integration and closeout modules; Realms encounter and combat actions; combat-screen command, operation and screen modules; mixed Roll/source-use/Character Item and firearm modules. Read-only history/reference exports must be distinguished from mutations. Mixed modules cannot be indiscriminately disabled: Creature preparation, general Rolls, noncombat source use, inventory references and legitimate lifecycle processing remain needed.

No independently running combat cron/scheduler was found in the audited services. Old UI polling/read routes and mutation-driven orchestration are still execution surfaces and require explicit boundaries; absence of a scheduler does not establish safety by itself. The audit precedes boundary implementation and does not claim those later passes complete.

## Pass B — Atlas retirement receipt

**PASS for the targeted retirement implementation.** Atlas remains a named World destination and displays Coming Soon with World/Worlds return links. The World workspace no longer imports or mounts the native editor. Town record management no longer mounts the map browser/creation controls. Existing saved map references and record discovery point explicitly to Coming Soon, preserving timeline/year/review/ordinary context. Legacy nested Atlas paths route server-side to this same destination after their existing guard.

Native selector parameters are normalized without changing the input or stripping shared narrative context. The central HTTP boundary rejects Atlas-exclusive mutations with HTTP 410 only after authentication/parent access and before retired body parsing or execution; historical native dispatch through a shared path is also fenced. Existing older Atlas/geography API retirement remains in place. Shared Town metadata writes remain available, while the mixed Town endpoint explicitly refuses map placement/removal commands. No database, schema, protected reader, numerical service, source-rights registry, asset, recovery draft or owner configuration was removed or changed.

Files: availability policy/tests; new placeholder/component CSS; World HTTP boundary; mixed Town HTTP route; World workspace, Town library and discovery link adapters; retained nested Atlas route; this report. Existing authoring implementations and domain services remain available for inspection.

Targeted validation: all nine policy/HTTP/route-import-graph cases passed. The real HTTP wrapper was executed with isolated actor/authority fixtures covering anonymous, outsider, viewer, administrator review, owner and editor; retired bodies/services remain unread/unexecuted, forged Origin fails, private/no-store headers remain, and retained reads/shared writes still execute. The import graph from all mounted application page/layout/route roots reaches no retired Atlas editor. Changed-file ESLint passed. The first HTTP test fixture incorrectly rejected a projection module at import time; correcting its fixture to reject an actual projection call retained the original refusal and changed no application safeguard. Comprehensive real-browser/database/current-schema and signed-release verification remains assigned to Pass F; no redundant production build was run for this intermediate pass.

## Ordered implementation receipts

| Pass | Scope | Classification | Commit/push and evidence |
| --- | --- | --- | --- |
| A | Source and association audit; preservation plan | PASS | `0ad5acda5c9c11b294dd7c88a107db30be13035e`, pushed to `origin/main`; resolved inventory/link/staged-scope review. |
| B | Atlas placeholder, entry paths and mutation retirement | PASS | Separate retirement commit; 9 targeted cases and changed-file lint passed; final integrated browser/data proof remains in F. |
| C | G.O.D. preparation, with combat boundaries first | INCOMPLETE | Not implemented yet. |
| D | Active mapless noncombat and Player gameplay | INCOMPLETE | Not implemented yet. |
| E | Comprehensive combat execution retirement | INCOMPLETE | Not implemented yet. |
| F | Compatibility, integration, final signed release | INCOMPLETE | Not implemented yet. |

Overall implementation is **INCOMPLETE** until the remaining passes and release qualification finish. No claim of restored parity, owner acceptance, device acceptance, selected-backup compatibility or deployment is made by Pass A.
