# Atlas V2 map architecture, Major Pass 2

Status: Pass 2A renderer foundation locally verified. The independent urgent 0172 hotfix is published and qualified at `97df9a3453aec666331945f5555ff7a549e82f64`. Passes 2B–2F and the permanent guided-migration supplement remain unfinished. Major Pass 1 `1bb215aea7d544e3012ddad63ddef5eb0a6eb14a` was explicitly accepted by the owner. This bounded A3–A5 assignment does not revive old Atlas, Earth authoring, RPG Creator, combat or graphical Convergence gameplay, and does not authorize Major Pass 3 or agent Production deployment/migration.

## Shared browser renderer

`src/features/map-rendering/model.ts` is a renderer-neutral read contract. It contains logical dimensions, ordered visual layers, immutable artwork identities/versions, tile samples and objects with logical anchors/footprints. No Phaser instance, camera, zoom, React state or display pixel becomes authoritative map data. The new persistence model belongs to 2B. Tactical calibration will be exactly 3 ft by 3 ft; visual artwork resolution and camera zoom remain independent. Uncalibrated maps must not display invented physical distances or mechanics.

`MapCanvas` mounts a browser-only dynamic import after its element exists. A discarded React StrictMode mount cancels its pending import/load; a changed reader during mounting is applied after initialization. `createMapSurface` owns one Phaser Game/Scene, texture set, input listeners, pointer capture, keyboard state and ResizeObserver. Cleanup cancels initialization and pending loads, releases the observer/listeners/textures/canvas and flushes Phaser's public pending-destruction step without depending on another animation frame. No private Phaser teardown method is invoked.

Phaser **4.2.1** is pinned exactly in the lockfile. Its sole installed runtime dependency is EventEmitter3 **5.0.4**. Both are MIT; exact installed license copies and hashes are under `public/atlas-v2/licenses`. No Phaser AE or paid extension is used. Official references: [release source/package](https://github.com/phaserjs/phaser/blob/v4.2.1/package.json), [MIT license](https://github.com/phaserjs/phaser/blob/v4.2.1/LICENSE.md), [rendering concepts](https://github.com/phaserjs/phaser/blob/master/docs/Phaser%204%20Rendering%20Concepts/Phaser%204%20Rendering%20Concepts.md).

AUTO uses the available WebGL renderer with Canvas fallback; the explicit Canvas fallback was exercised. Phaser 4's Canvas backend is deprecated and cannot be assumed to support every future WebGL feature. This foundation uses tested orthogonal tilemaps and ordinary images, not GPU-only tilemap APIs. Actual instance diagnostics report the backend/version and maximum texture edge. The owned browser used **WebGL 1.0 / OpenGL ES 2.0**, even though its separate hardware-probe canvas could obtain WebGL2. Future effects require fresh fallback testing.

## Bounded rendering and input

Detail uses 32×32-cell tilemap chunks and object culling. The cache retains at most 48 groups, evicting least-recently-used off-camera chunks. Views above 24,000 logical cells or the group budget use a bounded artwork overview (maximum 1024 pixels on its longest edge), generated in yielding slices. Run-length stamping repeats actual downsampled artwork rather than replacing environments with colored placeholder rectangles. Artwork is same-origin and version pinned; its manifest dimensions, decoded dimensions, device texture edge and 64 MiB base-level RGBA budget are checked before use. Driver/GPU overhead is not represented by that estimate.

The focused canvas handles arrows/WASD, Home/fit, plus/minus zoom, wheel zoom, middle/space drag, and two-finger pan/pinch. Wheel input outside the canvas still scrolls the document. DOM pointer callbacks expose logical cells and stroke phases for 2C. Physical movement/combat rules are absent. Resize follows the actual container, including the verified 390-pixel layout. Native Chrome touch events were dispatched through CDP; this is not physical-device acceptance.

## Initial standards and measured evidence

Initial standards are **64-pixel artwork and display cells**, maps up to **1024×1024 logical cells**, up to **eight layers** and **4096 objects**, with the existing render budgets above. The renderer enforces these foundation limits; 2B must enforce authoritative storage/request limits and 2F must qualify the complete editor. Very wide/dense views may use the bounded overview until zoomed in. Future limits require measured evidence rather than a relaxed guard.

The same original generated 16-frame artwork, terrain distribution and object placements were rendered at 32/64/128 artwork pixels. Each map had populated ground, a detail layer, and 16/256/4096 objects for the three sizes. Hardware: Windows, Ryzen 5 5600G, 12 logical processors, 32 GiB RAM, Radeon RX 6600 through ANGLE/D3D11, headless Chrome 134, 1280×900 viewport, DPR 1. These are development-machine measurements, not owner-server, low-end, phone or artistic acceptance.

| Logical size | Art pixels | Ready, ms | Detail/pan p95, ms | Base RGBA estimate | Observed JS heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| 64² | 32 | 366 | 16.8 / 16.8 | 0.31 MiB | 11.32 MiB |
| 64² | 64 | 57 | 16.8 / 16.8 | 0.50 MiB | 12.55 MiB |
| 64² | 128 | 80 | 16.9 / 16.8 | 1.25 MiB | 14.10 MiB |
| 256² | 32 | 93 | 16.9 / 16.9 | 4.06 MiB | 19.36 MiB |
| 256² | 64 | 96 | 16.8 / 16.8 | 4.25 MiB | 18.55 MiB |
| 256² | 128 | 95 | 16.8 / 16.8 | 5.00 MiB | 17.43 MiB |
| 1024² | 32 | 449 | 16.8 / 16.8 | 4.06 MiB | 29.14 MiB |
| 1024² | 64 | 445 | 16.9 / 16.8 | 4.25 MiB | 18.53 MiB |
| 1024² | 128 | 456 | 16.8 / 16.8 | 5.00 MiB | 31.92 MiB |

Only the first row includes a cold engine import, so its load time is not a fair resolution comparison. All three-layer cases measured about 59.94 FPS in overview, detail and pan. The initial per-cell overview implementation took 4.1–4.6 seconds at 1024²; the retained first report records that result. Run-length stamping reduced preparation to about 445–456 ms without reducing the grid, layers, objects or artwork. The separate eight-layer 1024² stress case used 32 active groups, about 663 ms preparation, 18.1 ms p95 and 55.6 FPS. The complete editor's final performance requirements remain open.

Thirty-two-pixel artwork loses small architectural/foliage detail. Sixty-four retains useful detail at a quarter of 128's base sheet memory (256 KiB versus 1 MiB); 128 remains an import option. Source art is retained with tool/provenance and deterministic nearest-neighbor slicing. The first generation failed genuine background transparency; the background-extraction edit provides real zero-alpha object backgrounds. Terrain alpha is still near-opaque rather than completely opaque, and the final coherent pack/seams/alpha review belongs to 2E. Do not promote this foundation sheet to owner-approved final art.

Private diagnostics, nine matched screenshot pairs, the Canvas fallback and 390-pixel view, raw metrics, first slow report and lifecycle results remain ignored under `artifacts/atlas-v2/pass-2a-renderer`. Twelve repeated mount/destroy cycles, aborted lazy import, aborted image loading, overlapping replacements, real React StrictMode, input and Canvas cleanup passed. CDP JS heap is sampled actual process evidence; estimated RGBA bytes are not measured total GPU memory. No full local production build was duplicated; mandatory final production build/release qualification remains hosted.

## Remaining sequential implementation

### Pass 2B persistence checkpoint

Migration `0173_world_pixel_maps` is additive and requires ledger **174**. No shared DEV or Production migration has been performed. The six new tables hold independently owned map heads, immutable revision snapshots, explicit checkpoints, immutable content-addressed 32×32 chunks, artwork slicing manifests and retained asset-version uses. Existing map/terrain tables and associations are unchanged. All nine families use one versioned logical document; tactical calibration is enforced as exactly 3 ft by 3 ft by both input validation and the database guard. Uncalibrated maps carry `null`, independently of artwork pixels. Mechanical classifications, elevations, walls/doors, cover, visibility, interactions and descriptive connection references remain optional metadata; no movement/combat rules are inferred.

Chunk bodies use sparse ordered runs and independently keyed mechanical metadata. A uniform chunk occupies one run. Revisions and Campaign forks share immutable bodies while copying only document manifests; a changed chunk creates a new checksum. The source snapshot contains map heads and pinned body references, not every historical revision or repeated artwork. Backup inventories retain all bodies, versions and asset files. New references must include their checksum-verified body or already belong to that same map; knowing a different map's hash grants no access. Input limits are 8 MiB per save, 4 MiB database document, 32 MiB hydrated map, 8192 chunks, 16 artwork versions and the measured renderer limits. Saves refuse missing/altered chunks, stale revisions, changed retry payloads and cross-World locations. Referenced maps are archived rather than deleted. Current, historical and checkpoint creator attribution blocks account deletion (171 reviewed User foreign keys).

New map rows participate in the existing source capture, identity allocation, dependency closure, entitlements, selective unit imports, conflict review and immutable lineage. An ordinary source creates immutable public visual projection bodies without changing original heads/chunks/history, withholding hidden layers and mechanical/private annotations. Protected source releases retain authorized full definitions. Only full protected-content editors may mutate complete maps; redacted readers cannot overwrite hidden work. Every inherited custom artwork version still requires independent recipient rights through the established dependency policy. Imports replace an explicitly reviewed whole map unit, never arbitrarily merge drawings. A location association uses the existing same-World geography identity and is independently remapped in Campaign copies.

Owned PG18 verification passed fresh 174-migration creation and populated 173→174 preservation, exact original ledger/World bytes, all nine families, immutable body/history guards, location association, geometry, checkpoints, exact retry, unknown-hash/cross-World/stale-save refusal and actual account deletion blockers. The real original→source release→Campaign A/B journey verifies independent map identities with shared immutable chunks; A's terrain, object, layer, duplicate, historical restore and archive/reopen preserve B and original exactly. A later source edition requires explicit local-conflict replacement and exact retry, preserving both other Worlds. The first history-restore test exposed creation-timestamp conversion; updates now leave that immutable column untouched. Retain the failed receipt and corrected results under ignored `artifacts/atlas-v2/pass-2b-*`.

The browser editor, custom upload UI, complete recovery/tools and final performance remain subsequent passes. This checkpoint's signed image, if published, is not a completed Major Pass 2 or an approved live migration. The permanent guided migration supplement remains required before the migration-bearing assignment is operationally ready.

- **2B:** independent versioned World/continuity map persistence, calibrated and uncalibrated map families, sparse immutable chunks/checkpoints, asset version rights, real location links and independently scoped source/import lineage.
- **2C:** new Atlas workspace/editor, existing shared page/card theme, actual tools/objects/camera/navigation, map lifecycle and explicit database save. Old retired routes stay fenced.
- **2D:** complete layer/selection operations, bounded stroke undo/redo, resize/recovery, exact retries/conflicts, account/World/context/map-bound retained drafts and immutable history restoration.
- **2E:** final coherent original environment pack and standards, asset browser, validated private PNG/WebP upload/slicing/rights/versioning and automatic transitions with manual fallback.
- **2F:** actual saved village and complete tools, original/two-Campaign isolation and imports, negative authority/recovery tests, fresh/populated migration and paired recovery, final complete-editor metrics/screenshots, noncombat regressions and exact-main signed release qualification.

The [guided database-update supplement](guided-database-updates.md) remains mandatory alongside these passes. Its permanent owner approval, exact-target migration rehearsal and safe cutover must support the final map schema. The independent [0172 checksum hotfix](../operations/migration-0172-checksum-compatibility.md) must be delivered first; a push alone is not a deployable release.
