# Atlas V2 practical scalability

The owner's Major Pass 2 supplement prioritizes approachable mapmaking, reliable editing and ordinary-computer performance. It does not authorize scientific geographic simulation or extreme-map implementation. Preserve the accepted 2A–2D foundation, original roadmap, artwork/continuity/rights requirements and guided deployment supplement.

Logical dimensions, artwork pixels, physical calibration and camera zoom are independent. Tactical cells remain exactly 3 ft square. World/regional calibration is configurable; an uncalibrated map has no invented distances. Detailed locations belong in connected maps at their appropriate scales.

| Family | Long-term planning target |
| --- | --- |
| Building/interior | 1024 × 1024 |
| Dungeon/underground | 4096 × 4096 |
| City/settlement | 8192 × 8192 |
| Region | 8192 × 8192 |
| Continent | 16384 × 16384 |
| Planet | 32768 × 16384 |

These are planning targets, neither enabled limits nor minimum dimensions. Current qualified foundation tests cover 64, 256 and 1024 edges, including sparse objects and bounded dense layers. Initial application safeguards remain 1024 per edge pending the combined 2F review; 1024 is not a permanent architectural ceiling. Maps may be rectangular and expand through explicit, reviewed anchored resize. The ordinary default is 64 × 64.

The existing immutable 32 × 32 sparse CAS chunks, stable map/version identities, viewport detail rendering and bounded retained textures are suitable foundations. Future dimensions require reviewed additive schema/contract changes and evidence; never edit committed historical migration 0173 to raise a limit. Audit coordinate validation and chunk-key patterns, object bounds, flattening/index arithmetic, selection/fill/resize costs, history/draft byte budgets, save transfers, initial hydration and overview generation together. Larger dimensions alone do not qualify a usable map.

Current API hydration has a 32 MiB bound and overview generation is bounded by current enabled dimensions. Those are explicit implementation limits: future large maps may require per-window chunk loading and incremental overview updates. Preserve configurable resource budgets and safe refusal/recovery; do not allocate enormous populated grids merely to demonstrate theoretical capacity.

Pass 2F must measure progressively larger sparse maps and realistic populated areas within reasonable budgets, including navigation, painting, selection, incremental saves, normal reopening, expansion and recovery. Record client memory/responsiveness, stored bytes and actual network transfer. Distinguish implemented capabilities, measured production limits and future capacity. Existing desktop GPU and responsive-viewport proof is not physical low-spec or native-device acceptance. Let the required Ubuntu workflow qualify its real production build and deployment fixtures. Templates, construction kits and specialized map-family authoring stay in their existing later passes.

## Canvas and tool proximity correction

The editing toolbar now attaches to the canvas workbench and sticks below the measured site navigation. Tools scroll horizontally on narrow screens; undo/redo/save/view controls and a selection-action popover remain beside the canvas. Palette/properties have bounded internal scrolling, and layer/resize administration is collapsed below the workbench.

Owned actual Next.js/Chrome tests passed at 1680 × 1100 and 390 × 844: selecting Object kept the canvas visible and changed vertical page scroll by less than 3 px. The same journey passed painting, database save/readback, object transforms, layers, selections, undo/redo, resize, checkpoints, historical preview and lost-acknowledgement IndexedDB recovery/exact retry. Screenshots: `artifacts/atlas-v2/canvas-tools-1680.png` and `canvas-tools-390.png`; final receipt: `pass-2d-canvas-layout-final.log`. Preserve the earlier phone sticky-offset failure and the subsequent offscreen pointer-observer failure. Corrected tests target visibly exposed canvas coordinates; no authorization or safety assertion was relaxed.

The new 2E artwork manager/packages, comprehensive 2F proof and guided migration utility remain ongoing. This correction does not declare the combined assignment deployable or authorize a shared DEV/Production transition.

## Native sparse-editor measurements

The owned 2F browser uses only the website's controls to author and save a 64-square village: 4,096 ground cells, two layers, 24 objects, grass, shore/water, connected automatic roads, seven cottages, well, vegetation and imported fantasy/modern/science-fiction artwork. A normal reload matches the exact saved document. A one-cell edit sends one body (7,716 request bytes), compared with the four-body village save (17,487 bytes); the other three body hashes remain exact.

The same saved village then expands through the reviewed northwest resize to 256 and 1024 square. All original chunks, objects and exact 3-ft calibration survive. Actual focused keyboard navigation, rectangular selection, a brush edit and normal reopening pass at each size. Expansion sends zero body payloads; the following one-cell edit sends one. No dense million-cell map is allocated.

| Logical edge | Retained chunks after edit | Unique body bytes | Expansion through save acknowledgement | Edit request bytes | Pan p95 | Sampled JS heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 | 6 | 11,408 | 1,962 ms | 7,826 | 18.2 ms | 162.2 MiB |
| 1024 | 7 | 11,493 | 1,816 ms | 7,940 | 18.1 ms | 150.4 MiB |

Each pan sample contains 120 real animation frames; the village sample contains 240. The test retains an explicit 100-ms p95 investigation threshold and a 512-MiB sampled-heap threshold, alongside every existing renderer/storage/history/request safeguard. The sampled heap is not peak memory or total GPU memory, and expansion time includes client work and the database acknowledgement. These are development Chrome measurements on the previously documented 12-thread desktop (browser reports 8 GiB device memory), not physical low-end/phone qualification or a production-server benchmark. The exact-image hosted journey remains mandatory. Private receipts/screenshots are `pass-2f-village-*`, `pass-2f-scalability-results.json` and `pass-2f-sparse-256/1024.png` under ignored `artifacts/atlas-v2/`.

The canvas now explicitly displays loading and a supported page-reload instruction on rendering failure. Ready state waits for the latest reader; cancelled/StrictMode mounts do not publish a stale surface. Actual lifecycle tests prove ready/loading acknowledgement, an unavailable image's actionable error, repeated/cancelled mounts and zero leaked canvases. Preserve the first offscreen screenshot and the subsequent pre-render screenshot as observer errors. The corrected native capture requires a visible canvas, its ready acknowledgement and actual rendered frames; it does not turn a blank startup surface into visual acceptance.
