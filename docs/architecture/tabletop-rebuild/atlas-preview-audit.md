# Pass 6A · read-only Atlas review

**Current direction** · [Owner continuation](continuation-05-06.md) · [Rulings](../../rules/tabletop-continuation.md) · [Progress](STATUS.md). The earlier questions and authorization limits below describe the baseline before the five decisions. Complete isolated 5 and mapped 6 only. Live combat remains closed.

[Checklist](STATUS.md) · [Original Atlas contract](atlas.md) · [Simulator gate](simulator.md) · [Overnight assignment](overnight-04-05-06a.md)

Reviewed on December 29, 2026 at `6caf1d6991f8b60b3f0799b142f5151496f8e3ab`. The simulator has material open rulings. That limits this pass to analysis. **Preview blocked.** No route, grant, editor, map copy or migration was added. No Campaign, World or map data was accessed for this review. Existing mapless play continues. In `src/features/convergence/workspace/play-table.tsx`, Map unavailable offers Return to Narrative.

## Three checks against the current implementation

Paths below are relative to the repository. Each finding independently prevents a safe preview.

| Required property | Evidence | What remains |
| --- | --- | --- |
| Current right to present this map to this particular user | `src/features/worlds/atlas-read-model.ts` exposes server-only `readAtlasModel(userId, worldId, mapId, revision, audience, window?)`. It calls `worldReadAccess` for Atlas. A referee must have protected access and creation rights. The v1 model carries audience, World, map, revision, document and bodies. It has no Campaign, Session, Scene or Character binding. `src/db/world-continuity-schema.ts` records continuity and release context. A relationship does not establish a participant's entitlement. | Require an explicit World-authorized Campaign publication, an exact map revision and a server-derived audience for each read. Intersect the current Session, Scene, role and Character control with the active grant. A G.O.D. cannot confer World privileges. A Player must never need editor rights. |
| Repeatable Player view when the source advances | `src/features/worlds/pixel-map-service.ts` allows privileged historical reads in `readMapRevision`. Ordinary revision windows require the current revision. The adapter's Player read requests the current map and rejects an archive or mismatch with 409. The independent `pixel-maps` route also restricts history. Searching `readAtlasModel(` found the adapter and the unified Atlas browser test. The latter uses the same actor twice for revision 5. | Decide whether an authorized frozen Campaign publication can survive a subsequent edit. If allowed, serve an immutable safe snapshot or an independently reviewed historical Player projection including windows. If revision 5 is unavailable after 6 appears, give the group a mapless path and require an explicit new publication. Never substitute revision 6. |
| Safe geometry, derivative images and attribution for the selected audience | `ordinaryChunkBodies` and ordinary projection filter layers, objects, bodies and hashes. They lack live discovery state. `pixelMapArtworkPinned` checks versioned use. `src/app/api/worlds/[worldId]/pixel-artwork/route.ts` separately controls World image access, derivatives and bytes. `src/app/api/artwork/image/route.ts` serves a separate artwork path. Transitions and overviews also sit outside the basic read model. None of these is a Session-scoped asset manifest. | Inventory each approved asset and version, including native sheets and imported backgrounds. Require current display rights. Exclude hidden objects, notes, actor positions, links, destination hints, metadata, thumbnails and raw files before responding. Use preapproved safe images or server-generated restricted tiles. A mask leaves the image bytes on the device. Refuse the view if disclosure cannot be bounded. |

## Rendering and future acceptance

Reuse `AtlasReadModel`, the authorized server adapter, `mapReader`, `MapBodyCache` and the existing Phaser surface in `src/features/map-rendering`. Keep Worlds as the only author. Preserve rectangular bounds, wrap, transforms, opacity, layer order, native and imported artwork and independent axis calibration. The tests in `unified.test.ts` keep a five-foot visual guide separate from the three-foot tactical cell. A sketch without physical calibration cannot establish distance. Unknown chunks and unavailable assets cannot imply open terrain. Partition any cached results by immutable source and effective authority. Discard them on revocation or identity change.

The following tests require a later authorized bridge. **All remain unexecuted.**

1. Create an isolated, explicitly granted Campaign with two genuinely different accounts, one G.O.D. and one Player controlling an assigned Character. Add outsider, other Scene, removed role, different Campaign and different Character controls. Compare authorized views of the same rectangular map at the same pin. Check the Player receives no World editing access.
2. Compare the actual response bodies, manifest, network requests, overview, entrance records, historical windows, chunk hashes, raw image URLs, derivatives and thumbnails for hidden sentinels. Test direct access, stale URLs and copied identifiers before and after grant withdrawal, control loss, reconnect and reload. Include secret text baked into an imported image.
3. Advance the source, revoke an artwork version, remove a historical body and archive the map independently. Verify exact pinned output where still authorized, otherwise a clear unavailable state with continued Narrative, chat, dice and sheets. Include a Session with no map. Check visible alignment and scale on resize and zoom.
4. Compare complete source revisions, history and artwork before and after preview. Confirm no editor, movement, transition or combat command became available. Record screenshots and network evidence privately.

## Executed evidence

The existing contract suites passed 95/95 with zero skipped, cancelled or failed. They exercise map geometry, existing grant boundaries, artwork and Tabletop regressions. They cannot prove the future access path. Local record in `artifacts/phase0-convergence/tabletop-p6a/contracts.log`.

```powershell
node --import ./scripts/register-test-css.mjs --import tsx --test src/features/map-rendering/*.test.ts src/features/worlds/world-permissions.test.ts src/features/worlds/atlas-assets.test.ts src/features/worlds/artwork-intake.test.ts src/features/convergence/tabletop-rebuild.test.ts
```

**Historical question, now resolved in favor of the authorized Campaign pin.** If a World author approves revision 5 for a Campaign and later publishes revision 6 with a secret room, may the Campaign keep using a pinned, Player-safe revision 5 while the grant and artwork rights remain active, or should the map become unavailable until reapproved? Explicit withdrawal must always deny subsequent reads. No later map work or live combat is authorized here.
