# Worlds and Atlas map creation

This is an implementation and validation record. Publication, release eligibility, production deployment, physical print review and owner acceptance have separate evidence. See the [architecture audit and baseline](../architecture/atlas-v2-unified.md).

See [current map sizes, brush controls and resize safeguards](atlas-v2-flexible.md) for the later drawing corrections. Earlier measurements below describe the original unified editor.

## Try it in a new test World

1. Open Worlds, create or open a World you can edit, select Atlas, then Create a map. New maps start private. Save map is the explicit action for later edits.
2. Choose Start from scratch and select a family. Start with a suggested size or enter both cell counts. The background color is optional. Starting terrain fills the drawing layer. Use Grid preferences to start with square or hex lines, or hide them.
3. For an existing illustration choose Import existing map. Pick a still PNG, JPEG or WebP. Review the picture, enter the creator credit, and confirm original authorship only for your own work. Save image to my library creates a private, reusable artwork version. You can also choose permitted images already in the library. The library copy stays available if you cancel map creation.
4. Check the type, name, width and height. Enter the physical width or height if known. Independent axes permit distortion. Review the placement preview, then choose Create imported map and confirm. Ground is your drawing layer. The background is locked. Choosing another type changes the suggested dimensions. Fit again if needed.
5. Open Artwork and layers, then Image layers to add a transparent overlay. Choose its name from Selected image. Show and unlock to edit it. Under Edit image use Fit image to map or Custom image position and size. Apply changes, raise or lower, and lock again. Coordinates start at the top left. Rotation is about the center. Replacing keeps the current width and uses the new proportions. Moving imagery leaves markings, locations, connected maps and grid points fixed. Undo before moving on if they no longer line up.
6. In Properties, open Location and scale. With Set scale choose Two points, click two landmarks, enter 150, choose Miles and confirm. Use Measure distance to check the same pair and switch the display to kilometers. The equivalent is 241.4016 km. Stop measuring to return to drawing. A single linear ratio approximates distorted world projections.
7. For printed grids choose Illustrated grid intervals and measure several intervals along a single grid direction. Use the first intersection or hex center as the origin. In Grid and snapping adjust spacing, offsets, thickness, color, opacity, visibility and snapping. Zoom in to check registration. Rotate the image first if needed. For tactical images, unlock the image and use Align an illustrated tactical grid. This explicitly sizes the picture around the first point. Re-lock it after checking. A five-foot interval spans 5/3 native cells. Every tactical cell still represents exactly 3 feet by 3 feet.
8. For an illustrated wall, open Gameplay information, choose Wall, then Property line and drag. Paint a Doorway and Difficult terrain beside it. Hide Show gameplay overlay to see the untouched artwork. Use Return to drawing before selecting with a rectangle or polygon. Apply properties to the selected cells. Save and reopen to verify.
9. Use Draw marker, click a location, finish the outline and name it. A World record can be linked later. For a child map open Parent map and footprint, choose the parent and anchor, apply the link, then save. Use the parent navigation to return. Each map retains its own scale. Use existing level tools for aligned floors.
10. Use a template lists authorized construction collections. Choose a template, give the copy a name and create it. Edits affect only the new map. Missing or archived artwork, unavailable families or insufficient rights can prevent new use. Obtain the required version from its creator. A kit contains objects and geographic arrangements. Use a template for a complete image layout.
11. Save before Export or print map. Check audience, area and layer choices. A player-safe output excludes protected content. Only authorized G.O.D. referee detail exports can include gameplay markings. Choose PNG for transparency. The SVG includes a flattened map. PDF tiled cell sizes use native tactical cells. Check a proof sheet at actual size before printing a large job.

## Save and revise an illustrated template

Start with a single illustration you own. In the saved map, expand Save reusable construction and choose Export map template. Open My artwork & tilesets. In Manage collection, choose the collection that already contains your image. Under Reusable kits and map templates, use Add Atlas construction to select the exported file. Name the template, record its creator and terms, choose the rights you can grant, validate the preview and import the collection. Return to Create a map, choose Use a template and select that collection. Give the copy its own name. The saved original stays independent.

Every custom source needs to belong to the same package at its exact version. The template file carries a layout, without source bytes. The private quick uploader makes an individual collection per upload. For multiple separately uploaded sources, prepare a compatible collection before sharing a template. Protected or hidden images are excluded. Template transfer omits private World links and does not transfer gameplay properties. Use a separate copy without cell mechanics for a template. To revise the collection, choose Prepare collection update and check the exact versions in the new preview. Existing maps retain their old pins.

## Recovery and operating limits

- Keep the original file. A failed upload leaves the map untouched. Retry the import or choose the saved version under Choose from my library. Existing pending previews, storage reservations and artwork recovery rules apply. If a working image is missing, check access and use Retry map images. A missing or corrupt original needs the existing paired recovery procedure.
- Refresh recovery is local to the same device, account and World context. Use Recover draft and review the database revision. Retry original save resends the retained request. Reopen or preserve a separate copy on conflict. Do not overwrite someone else's newer map.
- Source limits are 8 MiB, 8,192 pixels per dimension and 16,777,216 decoded pixels. The private owner allowance remains 256 MiB with the existing separate metadata, import and collection limits. The source is retained privately. The stored upright preview is at most 768 pixels. Working image maxima are 1,024, 2,048 and 4,096 on the long edge. Smaller sources are never enlarged by derivative generation.
- Up to eight drawing layers and eight independent image layers share 16 artwork pins. Sharing a source does not duplicate the original. Image placements are independent. Existing maps retain native bounds, 32 × 32 chunk addressing, 8,192 chunk references, 4,096 objects and the 32 MiB body cache. The editor caps each information stroke or selection application at 16,384 cells.
- Keep 64 MiB of estimated renderer textures. Native artwork on mixed maps is limited to 44 MiB. Decoded working images share at most 36 MiB, with 16 MiB reserved when selecting working images for additional view resources. Smaller allocations are used as needed. Navigation uses bounded overview and settled-camera rendering. Source files and derivatives have separate costs from the JS heap.
- Automatic grid density limits may hide lines when zoomed out. Snapping operates independently of visibility for measurements and precise placements. Native terrain and gameplay painting use square cells. There is no hex movement rule, pathfinding, combat, automatic image recognition or live Tabletop interface.
- Existing output limits include 4,096 pixels per edge, a 16 MiB source image allowance, 32 MiB overall scene/output limits, detailed areas up to 512 per edge and 65,536 cells, and 24 PDF pages. Grid output may need a smaller area. Hidden layers are a display choice. Use protected access separately for private material.

## Validation record

The owner exercises use isolated databases and authenticated browser accounts. Fixtures seed test identities. The new map exercises create Worlds, layers and map content through the visible website. SQL reads provide independent checks. Do not use a shared environment as a test fixture.

| Exercise | Evidence acquired | Remaining review |
| --- | --- | --- |
| 1. Illustrated world | JPEG, three named markers, native route, transformed translucent PNG, layer order, save, reload and independent coordinates | Owner visual review |
| 2. Battle map | WebP grid, measured five-foot interval while hidden, both hex orientations, unchanged three-foot cells, wall, doorway and difficult terrain with no tile runs | Additional physical-device grid alignment |
| 3. Native map | Paint, named structure, object, image, opacity, lock, undo, redo and reopen | Owner artwork review |
| 4. Distance | Actual camera picks, 150 mi and 241.4016 km through zoom and pan, preserved scale after reload, mathematical subcell and independent-axis tests | Cross-device pointing and browser magnification |
| 5. Connected maps | World, region, settlement, building, upper floor and underground through existing parent links. Return traversal and scale checks | Owner review of real record associations |
| 6. Permissions | Pending and accepted invitations, separate editor and ordinary viewer, protected image omission, direct preview, metadata, working bytes, revision refusal and read contract | Existing publication and shared artwork policies still apply |
| 7. Compatibility | Old-format native, database, transition, construction, connection, structure, continuity and portable-artwork regression fixtures | Exact-source release qualification required |
| Library editions | Imported a private image template through My artwork & tilesets, created an independently editable copy via the chooser, revised the source, verified the new version and preserved both earlier maps | Owner review of the intended distribution rights |
| 8. Failure | Missing working image and retry, invalid and excessive input, failed upload, replacement, lost acknowledgement, retained draft, changed revision warning, identical retry and one database revision | Real remote storage faults remain operational cases |
| 9. Output | Mixed PNG registration and alpha sampled, protected and player pixel comparison, rendered PDF visually checked against the map | Physical print and owner acceptance |

Use `node --conditions=react-server --import tsx scripts/atlas-v2-unified-browser.test.ts` with the existing owned runtime. Also run it with `--mixed`, `--failures` and `--templates`. Run these one at a time. The template test revises a private illustration and confirms that the source and the copy retain the earlier version. Hex lines use segment clipping at both map and export boundaries. The renderer benchmark uses `node --import tsx scripts/atlas-v2-renderer-browser.ts --unified`. Local evidence under `artifacts/atlas-v2/unified` is ignored and contains no owner maps. Earlier failed attempts are retained separately.

## Performance observations

Same Windows Ryzen 5 5600G and Radeon RX 6600 host, Chrome 134, 1280 × 900 DPR 1. The pre-change populated native browser fixtures from 1,024-square buildings through 32,768 × 16,384 worlds measured 16.8–50 ms pan p95, approximately 99–123 MB JS heap and 2,592–2,805 ms reopen. The table below is a separate synthetic renderer run with a small populated patch, deterministic spans, three drawing layers except for eight in the last row, loopback PNG working images and held-key navigation after zoom. Milliseconds include the initial surface creation. FPS is rounded.

| Logical dimensions | Working source edge × count | Load ms WebGL / Canvas | Pan FPS WebGL / Canvas | Sampled texture bytes |
| --- | --- | --- | --- | ---: |
| 40 × 40 | None | 465 / 53 | 56 / 56 | 364,544 |
| 128 × 128 | None | 113 / 255 | 56 / 55 | 1,310,720 |
| 512 × 512 | None | 74 / 34 | 56 / 55 | 4,456,448 |
| 2,048 × 1,024 | None | 55 / 35 | 56 / 55 | 2,359,296 |
| 4,096 × 2,048 | None | 57 / 27 | 56 / 56 | 2,359,296 |
| 512 × 512 | 1,024 × 1 | 111 / 51 | 56 / 55 | 6,553,600 |
| 2,048 × 1,024 | 2,048 × 2 | 124 / 106 | 56 / 56 | 19,136,512 |
| 4,096 × 2,048 | 4,096 × 1 | 162 / 141 | 56 / 56 | 35,913,728 |
| 2,048 × 1,024 | 4,096 × 8, reduced working detail | 219 / 178 | 56 / 56 | 40,108,032 |

Across 18 cases, p95 frame intervals were 18.1–18.3 ms and sampled JS heap was about 27–43 MiB. Four replacements in each 16-layer case held the same estimated texture cost. Each disposal left zero canvases. These numbers do not establish total GPU/process memory, physical integrated-graphics performance, network latency, long-session leak freedom or production user acceptance.

## Release boundary

Use the [permanent checks](pass-deployment-standard.md). No new SQL, server environment variable, direct schema operation, owner-data rewrite or service restart is requested. New optional fields require a reader with these capabilities. An older strict reader may reject a newer document or package. Preserve paired database and private media backups and the last known good release. Once extended documents exist, use a compatible forward fix, and do not assume an older binary can safely edit them. The owner separately controls deployment through the verified updater after exact-source qualification. This record grants no deployment or Tabletop authorization.
