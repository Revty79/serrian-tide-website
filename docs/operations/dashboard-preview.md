# Dashboard preview · visual pass 1

The owner requested work on main after the verified Tabletop 8–9 delivery. The preview is for visual review. No default rollout or later visual or Tabletop pass.

## Open it and undo it

1. In a development build of the website, sign in as usual. Visit `/access?dashboard=preview`. Ordinary `/access` keeps the original view, including after sign-in. A bookmarked preview URL opts in on that visit only.
2. Use Tab or move the pointer over the art. One click or tap opens the destination. The question mark explains a card, Take a Tour walks through the available paths and Escape returns focus. Help with this page still opens the original account guidance. The motion button pauses playback. Device reduced motion takes precedence.
3. Select Exit preview or visit `/access`. No cookie, theme preference, account, database, migration or deployment change is necessary. The preview query has no effect in optimized builds. For a source rollback, revert only the dashboard commit on main and recheck the result. The preceding Tabletop receipt is separate.

## Scope and provenance

- Started from clean synchronized `48f6fe33dedd7beea784bdf8f538480ffa823627`. `cdb972db998f73ce5007260a11e0cf6ab2793dd7` records Tabletop evidence only. The same server component `src/app/access/page.tsx` still authenticates, loads roles and checks World invitations, then uses the unchanged `src/features/navigation/access-directory.ts` for both renderings. All normal destinations and actions remain. Neither shared cards nor global CSS changed.
- Read-only reference [Revty79/Serrian-tide-web-final at 3428b1d2](https://github.com/Revty79/Serrian-tide-web-final/tree/3428b1d2fd3da7ae8f0aa4af60ba995f84c63db3). All 22 `public/dashboard/*.webp` sheets copied byte for byte, 1,390,834 bytes total. Six scenes appear at most. No opening of the unused Shop or office destinations. The source has a staff placeholder, Coming Soon badges, an account settings system, and a different set of working routes.
- Under `src/app/access/preview/`, adapted the reference’s `src/app/dashboard/dashboard.tsx` and `dashboard.module.css`, `src/features/directory/playback.ts` and `guidance.tsx`, and `src/help/guided-tour.tsx` and `guided-tour.module.css`. The donor guidance file has a TSX extension at this commit. Motion retains 176 × 96 backdrops, 96 × 88 poses, staggered eight-frame idle loops, 24 action frames and 125 ms intervals. Artwork failure leaves the labeled link and help. All colors around the artwork derive from the original site’s variables. No new dependencies, application shell or settings.
- The preview uses the site wordmark, background, link text and profile. It highlights the original PageGuidance in the tour and adds a direct Log Out using the existing auth client. The original dashboard has Return to login and Profile, with Log Out on authenticated destination pages. The preview retains both links. No new membership controls, flags or placeholder links. The tour is always replayable without storing a first-visit preference. The original crossroads key uses the Commons scene.
- With the same signed-in fixtures the all-role administrator sees Heavens, Realms, Worlds, Admin, Commons and Convergence. A Player sees Realms, Commons and Convergence. A pending invitation adds Worlds between Realms and Commons, with only the invited content available. The administrator without Player in the permanent test sees five destinations. Direct unauthorized visits redirect to the existing access or login screen.

## Local verification · December 30, 2026

All website and PostgreSQL 18 work used isolated development fixtures. No existing World, account, server configuration, shared DEV database or published appearance was used or changed. The isolated default was Serrian Tide. The active presets on shared DEV and Production are unverified.

| Check | Evidence |
| --- | --- |
| Navigation and appearance | `npm.cmd run validate:navigation` passed 47 tests and `npm.cmd run validate:appearance` passed 12. |
| Permanent preview regression | `node --conditions=react-server --import tsx scripts/appearance-browser.test.ts --access-preview` passed. Uses the existing disposable Appearance harness and new `scripts/access-preview-browser.ts`. Compares original and preview links, labels, help, tour, return, direct denials, invitation and sign-out. No changes to ordinary test assertions. |
| Browser journeys | Chrome with three synthetic signed-in profiles and a signed-out browser. Opened every available card and Profile and returned. Verified restricted URLs, World invitation inbox, logout and post-logout refusal. Touch, keyboard focus, Escape, motion, reduced motion, missing artwork, viewport pause, simulated document visibility and interval cleanup passed. |
| Screens and motion | Matched reference and working dashboard at 1440 × 1000 and 390 × 844. All six sets of 32 canvas frames matched the independently running reference. Checked both presets and a scoped custom override using the repository’s appearance functions in the test browser. No published setting changed. Tested widths 320, 360, 390, 720, 1024, 1280 and 1440. The 720 × 500 CSS viewport at double density checks 200% reflow equivalence. Physical devices, native zoom-menu operation, assistive technology and owner approval remain separate. |
| Libraries | Visited the existing Heavens Races and Skills pages, opened the same Harbor Kin and Seamanship records, inspected the editor and Preview tab. All 12 matched PNG pairs are identical, along with document dimensions, control positions, font, colors and control labels. No save or editing workflow changes. |
| Unit and lint | `npm.cmd run validate:unit` passed 3,402 tests in 458 files with no skips. The first concurrent run timed out in two authorization child processes. The independent rerun kept original timeouts. `node node_modules/eslint/bin/eslint.js src/app/access scripts/access-preview-browser.ts scripts/appearance-browser.test.ts --max-warnings=0` passed. |

### Earlier failures separately reproduced

Both `npm.cmd run validate:crossroads-navigation-browser` and `npm.cmd run validate:appearance-browser` failed identically on the preview inputs and a fresh archive of 48f6fe33. The former expects an obsolete `/chat` card. Current navigation uses `/commons` and also includes `/convergence`. The latter compares the first Skills library input border with a translucent color, but the actual value is solid. Their later assertions did not run. Retained both diagnostics and the unrelated UI. The exact library comparisons and current access regression above passed independently.

### Build and review

The plain `npm.cmd run build` attempt compiled successfully, then exhausted the default JavaScript heap during integrated TypeScript. This also happened on a separate unchanged 48f6fe33 archive. The following repository release sequence ran with no increase to the memory limit, in a private source copy with isolated runtime settings. It is a build check only. The separate project type check passed across all 3,315 original inputs including the feature tests and tooling.

```powershell
npm.cmd run typecheck
$env:SERRIAN_BUILD_CPUS = "1"
$env:SERRIAN_BUILD_SEQUENTIAL_CHECKS = "1"
$env:NODE_OPTIONS = "--max-old-space-size=3328"
npm.cmd run build
node node_modules/next/dist/bin/next typegen
node ops/typecheck-website.mjs --project tsconfig.website.json --noEmit --incremental false
```

Release compile, route generation and 3,640-file production type verification passed. In the isolated optimized server, the same four session cases gave the same regular links, text or login redirect with and without the preview query. No dashboard artwork was requested. No credentials or application settings were copied from an existing server.

Open `artifacts/phase0-convergence/dashboard/review.html` on the development computer for a paired gallery, `review.webm`, recorded canvas comparisons and the library checks. The local record includes both failed attempts and corrected observations. After the first CSS comparison applied test values too early, the final capture waited for the original help dialogue to open and close before applying test-only variables. No hydration warning in the final comparison. The zoom exercise prompted a narrower side panel and the Player view prompted a solid backing behind the footer links. Final motion, link, invitation, logout, browser and library checks used those adjustments.

Keep these captures, donor checkout and diagnostics out of Git. Only the reusable sheets are public assets. Review the design with the owner before default rollout, account screens or further visual work. No Production deployment.
