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

The interrupted 4A diff and its three untracked source files were copied to the ignored `artifacts/atlas-v2-major-pass-4/interrupted-4a/` directory before edits resumed. They use the existing Atlas editor, map history, artwork and geographic feature format. The implementation and all later phases remain subject to owned database, native browser and final exact-source release checks.
