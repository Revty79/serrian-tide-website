# Atlas V2 practical scalability

## Major Pass 3A implementation

The owner has authorized Major Pass 3. The retained Major Pass 2 planning and measurements below describe their original checkpoint; their 1024-edge activation limit is superseded by the new immutable `0176_large_map_windows` migration and its reviewed updater plan. See the [complete assignment](atlas-v2-major-pass-3-assignment.md) and [current pass report](../operations/atlas-v2-major-pass-3.md). Source implementation alone does not establish final release or target migration readiness.

The new family bounds are 1024 square for building/interior/mobile/tactical, 4096 square for underground, 8192 square for local/settlement/regional, 16384 square for continental, and 32768 columns by 16384 rows for world maps. Any positive smaller rectangle is supported. Tactical calibration remains exactly 3 ft square; other physical scales remain independent and optional.

Large opening uses an exact revision manifest and immutable overview summaries, then retrieves at most 16 chunk positions across up to eight layers per request. The existing 32 MiB full-hydration refusal remains; the editor instead uses a byte-bounded, scope-fenced 32 MiB LRU and never allocates a planetary grid. Dirty and active-edit bodies cannot be evicted. Hash checks, account/World/privacy checks, revision pins, unchanged CAS identities, the 8192-reference and 4 MiB document bounds, 8 MiB save bounds, 48 renderer chunks and existing texture budgets remain enforced. Immutable primary-key indexes cover body/overview lookup; spatial lookup enumerates requested manifest keys directly.

A layer can repeat one pinned artwork tile over its logical extent without storing individual cells. Explicit chunks override that background, including transparent erased holes. Overview updates patch changed chunk rectangles in a bounded texture. Close views retain the real nearest-neighbor artwork; summaries are a navigation aid rather than exact replacement data. A 35,748,336-byte owned body fixture proves that full hydration still refuses while windowed opening, ordinary projection and editing remain available.

Editing limits apply to work performed, independently of map dimensions: 256-cell brushes; at most 1,048,576 visited cells per edit or selection; cancellable/yielding paint and resize work; and explicit refusal with the original draft intact. Northwest expansion preserves unloaded chunk identities without a full scan. Moving/cropping at most 1024 populated chunk positions requires their exact bodies within the cache budget; a larger transform refuses before mutation. Checkpoints, restore, duplication and an exact older-base draft copy use bounded server-side validation. Partial device packets retain exact original revision references and require a live comparison before recovery; they are not portable server backups.

The full-screen workspace reuses one editor and renderer, with native full screen, a popover top layer, and a same-element viewport fallback. Canvas-local pointer capture/cancellation, middle-button default prevention, focus/visibility cleanup, wheel containment and keyboard scope operate in both modes. Side panels scroll independently; normal page scroll/inert/focus state is restored on exit. Logical camera center and unsaved state survive layout changes. Switching maps initializes the newly selected map's own view.

Final populated/connected construction, all genres, hosted actual-image measurements, signed installed-command acceptance and owner/artistic/physical-device review remain separate Major Pass 3 requirements. Do not interpret the DEV measurements as a completed Major Pass 3 release.

## Retained Major Pass 2 planning and evidence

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

The owned 2F browser uses only the website's controls to author and save a 64-square village: 4,096 ground cells, two layers, 24 objects, grass, shore/water, connected automatic roads, seven cottages, well, vegetation and imported fantasy/modern/science-fiction artwork. A normal reload matches the exact saved document. In the final measured journey, selecting Ground before the one-cell edit sends one changed body (10,927 request bytes), compared with the four-body village save (17,487 bytes); the other three body hashes remain exact. The earlier 7,716-byte sample painted on the structures layer. Its original receipts and screenshots remain retained rather than being relabeled as this different edit.

The same saved village then expands through the reviewed northwest resize to 256 and 1024 square. All original chunks, objects and exact 3-ft calibration survive. Actual focused keyboard navigation, rectangular selection, a brush edit and normal reopening pass at each size. Expansion sends zero body payloads; the following one-cell edit sends one. No dense million-cell map is allocated.

| Logical edge | Retained chunks after edit | Unique body bytes | Expansion through save acknowledgement | Edit request bytes | Pan p95 | Sampled JS heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 | 5 | 11,413 | 1,834 ms | 7,716 | 18.1 ms | 171.4 MiB |
| 1024 | 6 | 11,498 | 1,863 ms | 7,830 | 18.1 ms | 129.4 MiB |

Each pan sample contains 120 real animation frames; the village sample contains 240. The test retains an explicit 100-ms p95 investigation threshold and a 512-MiB sampled-heap threshold, alongside every existing renderer/storage/history/request safeguard. The sampled heap is not peak memory or total GPU memory, and expansion time includes client work and the database acknowledgement. These are development Chrome measurements on the previously documented 12-thread desktop (browser reports 8 GiB device memory), not physical low-end/phone qualification or a production-server benchmark. The exact-image hosted journey remains mandatory. Private receipts/screenshots are `pass-2f-village-*`, `pass-2f-scalability-results.json` and `pass-2f-sparse-256/1024.png` under ignored `artifacts/atlas-v2/`.

The canvas now explicitly displays loading and a supported page-reload instruction on rendering failure. Ready state waits for the latest reader; cancelled/StrictMode mounts do not publish a stale surface. Actual lifecycle tests prove ready/loading acknowledgement, an unavailable image's actionable error, repeated/cancelled mounts and zero leaked canvases. Preserve the first offscreen screenshot and the subsequent pre-render screenshot as observer errors. The corrected native capture requires a visible canvas, its ready acknowledgement and actual rendered frames; it does not turn a blank startup surface into visual acceptance.

The final local journey also observes individual native operations through the ready acknowledgement and two animation frames. These single wall-clock samples include Playwright scheduling, ordinary browser work and warm caches; they are not isolated CPU timings or statistical latency guarantees.

| Operation | Observed time |
| --- | ---: |
| Fill 4,096 ground cells | 285 ms |
| Paint the water rectangle | 516 ms |
| Select Ground as active layer | 159 ms |
| Save the village through database acknowledgement | 1,143 ms |
| Paint one ground cell | 274 ms |
| Save its one changed chunk | 1,188 ms |
| Reload saved editor through rendering readiness | 2,495 ms |
| Leave Atlas for Overview, with zero canvases remaining | 373 ms |
| Reopen Atlas with the exact persisted map | 807 ms |

The original expanded timing run completed those application and database checks but its Windows harness reported taskkill status 255 after the positively identified owned parent had exited. That run remains a cleanup refusal. The corrected harness independently checks the PID is absent and still requires its owned port to close; a remaining/reused PID or serving port refuses. The complete repeated native journey then exited zero. Private evidence is `pass-2f-operation-timings-cleanup-refusal.log` and `pass-2f-operation-timings-final.log`; earlier results remain under `before-operation-timings-*`. No owner process or port was stopped.

## Hosted software-rendering refusal and measurement boundary

The first exact-image Ubuntu artwork run exceeded the unchanged 100-ms sparse-pan p95 guard. Its original assertion did not retain the numeric sample/backend. A separate visible/focused Chromium 151 software-WebGL run reproduces 116.9-ms p95 at 256. An adaptive Canvas trial also produces 116.9 ms and was fully reverted; its code/result remain retained as a failed candidate. No backend optimization is claimed from it.

Independent empty-page and decoration-only controls run near 60 fps. Reopening the same retained owned village in one context profiles at 50.1-ms p95, predominantly idle/native time. A diagnostic removal of backdrop blur reaches 16.8 ms; the shared card styling remains unchanged. That comparison is diagnostic only, and its hidden-canvas control cannot establish equivalent focused navigation. It qualifies no release. The native journey now completes all two-account functionality before closing the finished Admin page, then samples the one visible editor with the same dimensions, content, inputs, 100-ms p95, 512-MiB heap, persistence and renderer bounds. The resulting single-editor software/default hosted tests still require their actual passing results. Multiple simultaneously active software-composited contexts are not silently counted as a passed workload.

The complete corrected journey passes at **66.9-ms p95 at both 256 and 1024** under visible/focused Chromium 151 / SwiftShader WebGL 1.0, with sampled heaps 88.9 and 101.8 MiB. It retains the populated village, both-account import/publication/update/archive/export assertions, exact database readback, 3-ft geometry, incremental requests and normal reopen/cleanup. Source renderer/backend and card appearance are unchanged. The older simultaneous-active-context workload remains failed; no claim of physical-device or multi-window software performance is made. The final hosted default-browser test remains mandatory. Private receipt: `pass-2f-single-editor-software-chromium-151.log`.

The explicit `--software-renderer` diagnostic option is confined to newly owned browser fixtures and trusted local test content, following [Chromium's documented SwiftShader switches](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md). It changes no installed browser profile, website, server or release safeguard. Hardware timing evidence remains under `hardware-operation-timings-*`; failing software logs, the refused Canvas diff, blank-page controls and retained-map CPU profiles remain separate private artifacts.

The actual hosted default-browser journey subsequently passes in Ubuntu [47131629309](https://github.com/Revty79/serrian-tide-website/actions/runs/47131629309), source `6b58ef37de482dd08e196fbbbf343398d50bf9e7`. Its single visible/focused editor measures 50.0-ms p95 at 256 and 50.1 ms at 1024, with 76,600,000 sampled heap bytes. Reported renderer is WebGL 1.0 / ANGLE Vulkan SwiftShader, on the owned four-CPU/16-GiB runner. The complete native artwork/village/persistence and separate-host paired-restoration assertions pass without changing the 100-ms/512-MiB guards or application styling/renderer. This retains the earlier multiple-active-context failure and is not physical-device or artistic acceptance. Source evidence does not qualify its failed publisher; every final exact-main release must pass all required publication and installed-updater gates independently.
