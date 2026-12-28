# Atlas map sizes and brush controls

## Start a map

Open Worlds, Atlas, Create a map. Choose the family and a size, or type the width and height in logical cells. The preview shows the proportions and total before creation. Use **Lock map proportions** to keep the current ratio as one side changes, rounded to whole cells. **Swap width and height** reverses the orientation. Leave physical scale unset for a sketch.

| Map type | Suggested width × height | Underlying maximum width × height |
| --- | --- | --- |
| Planet or world | 512 × 256 | 32,768 × 16,384 |
| Continent | 512 × 256 | 16,384 × 16,384 |
| Region | 512 × 384 | 8,192 × 8,192 |
| Settlement | 256 × 192 | 8,192 × 8,192 |
| Underground and dungeon | 128 × 96 | 4,096 × 4,096 |
| Building, interior and mobile | 48 × 32 | 1,024 × 1,024 |
| Tactical encounter | 40 × 30 | 1,024 × 1,024 |
| Local area | 64 × 64 | 8,192 × 8,192 |
| Galaxy | 512 × 512 | 2,048 × 2,048 |
| Star system | 256 × 256 | 2,048 × 2,048 |
| Constellation | 128 × 128 | 1,024 × 1,024 |
| Sky chart | 256 × 256 | 1,024 × 1,024 |

New World presets are Small 128 × 64, Medium 256 × 128, Large 512 × 256 (default), and Extra Large 1,024 × 512. Standard World creation from scratch or an illustration allows 1–1,024 on either axis and at most 524,288 cells together. For example, 512 × 1,024, 724 × 724 and 357 × 149 all work. Existing documents, saved templates, resize and history keep the technical limits. Separate object, artwork, storage and edit budgets still apply. A tactical square remains three feet.

## Navigate and draw

- **Fit map** or **Reset view** shows the whole canvas with a margin. Home fits a focused canvas. A fitted view adapts when the window changes or either side panel collapses. **Center map** keeps the magnification. Use **Full Screen** to gain drawing space.
- Wheel over the canvas to zoom toward the pointer. Pan with a middle drag, Space and drag, arrow keys, WASD, or two fingers. Pinch to zoom. The border marks the usable map. Outside the border is shaded.
- Choose **Brush** or **Erase**, then square or circle. Sizes 1, 2, 3, 5, 8, 12, 16, 24, 32, 48 and 64 are one selection away. Type any whole size from 1 through 256. The size counts cells across, at every zoom. Even sizes extend one extra cell right and down. The footprint clips at map edges and respects east/west wrapping. A drag is one undo action.
- For continents choose an artwork tile and **Fill by points**. **Add points only** helps with nearby vertices. Complete the area, then give the feature a useful name and terrain illustration in Properties. Brush over the coast for small islands. The drawing history retains at most 100 edits or 32 MiB, including outline points. Save milestones intentionally.
- To trace an illustration, use **Import existing map**, or add one from **Image layers**. Fit keeps the entire picture. Fill shows the clipped edges. Custom controls change position, size, angle and opacity. Lower the picture under the drawing layer and lock it. Paint on Ground, then hide or unlock and remove the image. The library original remains available. See [image rights, grids and print](atlas-v2-unified.md).

## Change the canvas

Open **Properties panel**, **Map size and resize**, **Resize map**. Choose an anchor from the three rows and three columns. Green is retained, blue adds space, red is removed. A resize translates content by whole cells and keeps the cell scale. Expanding from Top left keeps existing coordinates, including those on large sparse maps.

Save outstanding work before shrinking. Review the affected terrain, erased cells, gameplay properties, objects, complete crossing features and image clipping before accepting. Cancelling leaves the canvas unchanged. **Save changes** makes the new dimensions permanent. The preceding saved revision stays in **Saved history and checkpoints**.

A shift can separate an entrance or a fixed point or area on a connected map. Atlas refuses those shifts. Use Top left or review and relink first. An out-of-bounds child or entrance, invalid alignment point, protected content, locks and oversized edits can also prevent a resize. A nontrivial shift or crop requires the relevant bodies and remains subject to the existing one-million-cell allowance.

## What changed and why

The old presets suggested mostly square canvases. Width, height, database constraints and physical calibration already supported rectangles. The existing camera used uniform scale but did not automatically refit after layout changes. The old square brush repeated overlapping edits and gave little guidance about its footprint. The coverage summaries used for very large atlases could replace a small painted island with a translucent block when reopening or exporting at overview scale.

The editor now merges brush spans, keeps logical picking and preview together, and tracks whether the camera is fitted or manually positioned. For World, continental and regional canvases up to 1,024 on each axis, 524,288 total cells and 512 referenced chunks, fitted views refine visible brush marks using existing revision-checked windows. Overview exports can similarly refine the included references. Existing byte caps, artwork authorization and drawing limits apply. Large or denser overviews retain compact summaries. Zoom to see exact detail there. Image source resolution stays independent of map cells. Credits occupy a separate strip below the exported map.

No database change, service operation or data rewrite is required. The deployment operator uses the existing verified updater after exact-source release qualification.

## Reproduce on an owned fixture

Use the repository's normal PostgreSQL and browser test environment. Run browser fixtures individually because the owned development runner uses one shared build directory.

- `node --conditions=react-server --import tsx scripts/atlas-v2-flexible-browser.test.ts` checks presets, lock, orientation, seven aspect ratios, controls, visible brush geometry, reopen, download and crop history.
- `node --import tsx scripts/atlas-v2-renderer-browser.ts --unified` measures the synthetic Canvas and WebGL runs and teardown. See the separate large-map, geographic, construction, workspace and connection tests for populated end-to-end cases.
- `node --conditions=react-server --import tsx scripts/atlas-v2-unified-browser.test.ts` exercises imported maps, scale, permissions, PNG and print. Use separate invocations with `--mixed`, `--templates` and `--failures` for layer, portable and recovery coverage.

Keep private screenshots, exports and operational receipts outside Git. The owner's review and actual deployment are separate.
