# Atlas V2 Major Pass 4

Major Pass 4 is in progress on `main`. The assignment covers interior and floor-plan construction, multiple levels and entrances, underground maps, mobile and celestial maps, tactical authoring properties, permanent starter artwork, and integrated release qualification.

## Major Pass 3 transition

The independently deployable Major Pass 3 release is `ba7bbced6db2bb7c94eecc0bc301466c119d4b6c`. The signed installed updater passed the populated 173-to-180 migration and forward-recovery journey. Independent manifest, configuration and GitHub provenance verification placed this release first in ordinary `serrian-update` selection. Its immutable image is `ghcr.io/revty79/serrian-tide-website@sha256:8ae4ba8f8aa4b7c07ac0273bff780e11c4c2fd897196faaf63efb6e1b80368d8`.

| Gate | Exact-source result |
| --- | --- |
| Normal validation | [Passed](https://github.com/Revty79/serrian-tide-website/actions/runs/47285840581/attempts/1) |
| Environment disaster recovery | [Passed](https://github.com/Revty79/serrian-tide-website/actions/runs/47285840777/attempts/1) |
| Ubuntu website and actual-image artwork and guided updater | [Both passed](https://github.com/Revty79/serrian-tide-website/actions/runs/47285841012/attempts/1) |
| Signed publisher | [Passed](https://github.com/Revty79/serrian-tide-website/actions/runs/47285840615/attempts/1) |

The [Major Pass 3 register](atlas-v2-major-pass-3.md) retains the implementation history and earlier refusals. The local completion receipt, provenance evidence and owner installation instructions are retained under `artifacts/atlas-v2-major-pass-3/`. Artistic, physical-device and live deployment approval remain with the owner.

## Artwork upload

The earlier shared DEV investigation resolved a client-side validation failure caused by two required license fields that were collapsed. The manager still used the browser's unstyled file input. The current correction gives the official and private managers a visible **Browse files** button and a drop area with formats, limits and selected-file feedback. The native acceptance test requires the visible button to produce a real file-chooser event before it supplies each file and completes validation, import and publication.

The owned browser passed the three Admin chooser journeys with an individual PNG, a spritesheet and the portable starter ZIP. It also passed validation feedback and focus, preview, import, explicit publication, separate-account discovery and use, archive, and saved-map reopening. This correction has not been exercised on shared DEV or Production.

## Floor-plan checkpoint

Source `9beb9ebbe94bffc826ef45268af09f8f1de46d20` is the 4A implementation and the exact-schema predecessor used by the owned Ubuntu updater fixture.

The interrupted 4A diff and its three untracked source files were copied to the ignored `artifacts/atlas-v2-major-pass-4/interrupted-4a/` directory before edits resumed. They use the existing Atlas editor, map history, artwork and geographic feature format. The implementation and all later phases remain subject to owned database, native browser and final exact-source release checks.

The detailed-map editor now draws rectangular rooms, snapped walls and corridors, doors, windows, openings and stairs. Irregular layouts use the existing terrain and editing tools. The floor-plan panel provides path completion and cancellation next to the canvas. Room overlaps require review. Stable features carry names, World associations and descriptions. G.O.D.-only notes are filtered from ordinary reads, non-G.O.D. editor reads, and portable construction exports. The database test preserves those notes through a permitted public edit and preserves the original revision.

Migration `0180_map_floor_plans` adds a structural guard and takes the source to ledger 181. Fresh and populated owned PostgreSQL 18 passed. The immutable SQL SHA-256 is `4ebe44643bc414426e5e165483b53344ac54a767d19fd58151454d9dafe4abbe`. The reviewed guided plan and bootstrap checks recognise the ledger. Exact hosted release qualification remains pending.

## World overview and discoverability

Transparent vegetation painted as a terrain tile replaced the prior ground frame and revealed the dark canvas. The world, continental and regional palettes now select object placement for built-in sprites when a terrain paint tool is active. Geographic maps default to a grid-free overview with continuous, rounded terrain contours and flat colors for the stock terrain palette. Zoomed detail retains the pinned tile artwork. The renderer retains the existing overview, memory and viewport-loading limits. The cartographic colors and grid default were implementation decisions for the owner-reported case.

Layers are visible beside the canvas while the artwork list scrolls. Adding, hiding, locking and moving layers up or down are available directly, with naming, duplicating and removal under **Rename or manage layer**. The full-screen and panel controls remain visible on narrow windows, and **Browse tools** expands the existing tool list. The owned native test used the actual controls, a keyboard-opened tool list on a 390-pixel viewport, real map pointer actions, save and reload. It checked the rendered grass and two water fills and the saved vegetation objects, then moved an overlapping layer down and up, verifying visible pixels in both orders. The lower saved order and all artwork survived reload. The visual receipts are under `artifacts/atlas-v2-major-pass-4/`.

The first native check incorrectly requested an ordinary historical revision, which the existing authorization correctly refused. The corrected witness tests the ordinary current projection and separately asserts the historical refusal. An early screenshot exposed striped water and off-screen layers. The revised screenshot verifies the continuous overview and fixed layer controls. The first phone capture also found a shadowed test variable, corrected before the passing desktop and phone run. Independent owner and physical-device acceptance remain open.

## Connected floor and deck checkpoint

Source `6ac57416ea1df2fde414bdbca95a32bcb6966141` contains the connected level and layer-order work and is the exact-schema predecessor for the corresponding owned Ubuntu updater fixture.

Construction uses signed level order, a bounded alignment point, and independent map revisions. Active levels can be opened from the structure, including a lower basement with different dimensions. Previous-level outlines use the saved map manifest as a visual reference. From a selected structure, an author can create or open its linked interior. Group ordering and attachment reuse the existing hierarchy and same-World checks. The level root is remapped alongside the parent when materializing a Campaign continuity. The owned browser saved a furnished ground floor, created a separate basement, opened the ground floor, previewed the basement outline, and duplicated the furnished layout into a separate upper-level map. Explicit entrance transitions and the integrated continuity and style demonstrations remain in progress.

Migration `0181_map_levels` takes the source to ledger 182. It adds an active-level ordering index and same-World group and extent guards. No existing map row is rewritten. The immutable SQL SHA-256 is `fba035799be846d0f64215ac50bfaccd79504317aab34921efe5362b54762cf0`.

The earlier [4A normal CI run](https://github.com/Revty79/serrian-tide-website/actions/runs/47345641929) and [publisher](https://github.com/Revty79/serrian-tide-website/actions/runs/47345642021) refused the missing schema snapshot required by lifecycle tests. The current source includes both chained snapshots. The 17 focused lifecycle assertions and Drizzle's schema graph check passed locally. An initial connected-floor browser run exposed duplicate React keys shared by the floor panel and map history. The corrected floor panel uses its own map-scoped key, and the repeat journey passed with a browser assertion for duplicate keys.
