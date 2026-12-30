# Website visual rollout on main

## What changed

Sign in normally at `/login`. Everyone lands on one `/access` dashboard. Bookmarks with the former preview or original query open the same page. A card opens its destination with one click or tap. Hover or focus plays the scene. Its separate question mark explains the destination. Escape closes help and returns focus. Take a Tour can be replayed. The motion control pauses playback, and reduced motion uses still artwork.

The landing page uses the existing wordmark, type, background layers and theme variables. [Account screens](account-screens.md) keep direct URLs and the site's actual fields, username or email sign-in and recovery codes. See that record for the login and session choices.

Heavens keeps Campaign, Player and Character controls above its libraries. Six library destinations play the original office scenes. The Campaign menu keeps Campaign Information, Edit Campaign and Create Campaign. Open Campaign Communication and the Chronicle through Convergence.

Open Worlds → Campaign NPCs to choose a Campaign. This works before you have created any World. The NPC master sheet and detailed Creature records live under `/worlds/npcs`. Old bookmarks redirect with their query parameters. Detailed Race NPCs still use the shared Character editor with Worlds navigation and a return to the selected Campaign. NPC ownership remains with Campaigns. An invitation to a World does not grant access to the NPC tools.

Admin uses the original Users and Overview scenes. Artwork & Tilesets now has an animated mosaic and brush. Appearance has a mirror that changes the scene from moonlight to sunlight. Both new scenes use the original directory playback and reduced motion controls. Account permissions stay in the existing server components. No inactive management placeholders, Shop entitlement, extra office or staff routes were added.

Realms, Worlds and Convergence use compact scene headers, contextual tours and existing controls. The Commons keeps its conversation space. Atlas and live play use compact toolbar and panel treatments with replayable tours. The NPCs & Creatures panel links to the current Campaign's selection in a separate tab and points to Scenes or Encounters. Choose an editable Encounter, expand Add Creatures, refresh the list after a Campaign change, choose a Creature and quantity, then add them. Prepared groups remain references. The normal server checks and unchanged retry key still govern creation.

Session Chat keeps unsent text in the currently mounted Scene and clears the sender’s draft after the server confirms the send. No draft storage or automatic resend was added. One earlier offline run returned an empty draft. Both a traced repeat and a disconnect with a refresh in flight subsequently passed. The original trigger remains uncertain. After binding the draft to the open conversation, an exact label lookup failed even though the failure screenshot showed the text intact. A minimal populated textarea reproduced that lookup problem. The tests now identify the textbox by its exact accessible name and verify the actual value during disconnect and after reconnect.

## Sources and boundaries

- Baseline `48f6fe33dedd7beea784bdf8f538480ffa823627`. `cdb972db998f73ce5007260a11e0cf6ab2793dd7` records the verified Tabletop result. The dashboard-only development preview `6cecf29c08a160c7cd2a083acd5181e807a179cc` was superseded at the owner's request. Its validation, recovery and Ubuntu jobs passed. Publisher 52772761439 was cancelled at the job limit. It is not the combined release.
- Read-only reference [Revty79/Serrian-tide-web-final at 3428b1d2](https://github.com/Revty79/Serrian-tide-web-final/tree/3428b1d2fd3da7ae8f0aa4af60ba995f84c63db3). All 22 original `public/dashboard/*.webp` sheets are byte-identical, 1,390,834 bytes in total. The two new office sheets (`office-artwork.webp` and `office-appearance.webp`) add 303,282 bytes. They use the same pixel drawing functions and backdrop styles as the original office set. Original artwork and theme presets remain available. No dependencies or migrations were added.
- `src/features/navigation/directory/` adapts the donor's `src/app/dashboard/dashboard.tsx` and stylesheet, `src/features/directory/playback.ts` and `guidance.tsx`, and `src/help/guided-tour.tsx` and stylesheet. Eight idle and 24 interaction frames run at 125 ms intervals. Offscreen and hidden scenes pause. Failed artwork leaves a labeled link. The six available dashboard scenes matched all 192 captured donor frames. The existing site supplies the destination names and permissions, profile, sign-out and page guidance.
- The common `NavigationCard` and library components are unchanged. No changes to the timeline, Atlas data, drawing coordinates, visibility rules, initiative calculation, authentication server, published appearance or Production.

## Build and review

All test accounts, Worlds, Campaigns, records and palettes used for writes are disposable. Screenshots, video, logs, the reference checkout and other large files stay outside Git. Historical development screenshots are evidence of the earlier comparison, not a second dashboard.

- `npm.cmd run validate:navigation`, `npm.cmd run validate:appearance`, `npm.cmd run validate:unit`, `npm.cmd run typecheck` and ESLint on changed TypeScript files. Run repository tests with production secrets absent.
- `node --conditions=react-server --import tsx scripts/appearance-browser.test.ts --dashboard` checks direct login, signed-out, regular, invited and administrator cases, restricted routes, order, tour, help, logout and the absence of a second view. `npm.cmd run validate:crossroads-navigation-browser` checks desktop and phone navigation, path counts and Worlds authorization. Use only a private seeded database ending in `_dev` for the latter.
- `npm.cmd run validate:appearance-browser` covers Classic, Serrian Tide and a custom palette in its own PostgreSQL cluster. The old browser tests first failed against the original site. They used the old Chat, Tabletop, Town and Shop destinations, an outdated help heading and a Skills radio button as the sample text field. The current checks exercise Commons, Convergence, the real search field and the World workshop and dialogs. No theme was published to a shared site. The workshop test releases its own editing control before cleanup. This resolved a request warning during test shutdown.
- Matched 1440 × 1000 and 390 × 844 visits from Heavens on the baseline and new website used the same account and saved records. Race and Skill lists, editors and detail views match in control order, positions, fonts, colors and scroll dimensions across all 12 comparisons. The tests also changed, saved, reopened and restored the descriptive fields. Direct visits and navigation were checked separately after a scroll difference in an unmatched comparison. Keyboard, missing artwork, reduced motion, pausing, simulated visibility changes, focus restoration and 320–1280 CSS pixel layouts were checked in Chromium.
- The release build uses the repository's bounded, sequential Next build, type generation and separate full website type pass. The earlier monolithic build exhausted its heap on the original source too. The local optimized gameplay rehearsal uses `scripts/atlas-convergence-disposable.test.ts` with the flags described in [the battle report](../architecture/tabletop-rebuild/battle.md). A successful local build does not establish signed updater eligibility.

Before the owner moved NPCs to Worlds, the first palette check found a hardcoded landing shadow and the first unit run caught the missing wide NPC card. Both were corrected in the application at that stage. Atlas verification included drawing, saving and reopening a tactical map, toggling the grid, zooming and changing tools with the canvas in view at desktop and phone widths.

## Local verification

The three-phase optimized website build verified all 3,642 files. The focused desktop and phone review and the separate appearance and navigation browser commands above passed. The final unit run passed 3,402 tests in 458 files with none skipped. Navigation passed 47 tests and appearance passed 12. The account recovery suite passed eight groups on the account change. After the last visual fixes the same locally optimized build passed these separate disposable database journeys.

| Journey | Passed groups | Examples |
| --- | ---: | --- |
| N | 11 | Private draft through reconnect, older refresh, two Players, pending roll, replay, pause and stock contention |
| BATTLEOPT | 5 | Participant isolation, ties, restart, reconciliation and return to exploration |
| CRELOPT | 8 | Campaign lists, authorized selection, exclusion, re-enable and archived references |
| TACTICOPT | 4 | Mapped preview cancellation, interrupted movement, occupancy and exact Initiative |

The first sender-clear assertion could run as soon as the draft text itself appeared in the composer. The final check requires the message in the conversation log and waits for the sender’s confirmed, enabled, empty field. The offline player’s text is checked before, during and after the peer’s send. No test depends on a real account or shared database. Human artistic review, physical-device testing and any Production action remain separate.

## Navigation follow-up

The owner added three requests while the original rollout was in hosted review. These changes are included in the final visual source.

- The selected Campaign menu on Heavens was checked at 1440 and 390 pixels. Campaign Information, Edit Campaign and Create Campaign remain available. The two shortcuts are gone. Both tools remain in Convergence.
- Worlds opened the NPC master sheet before any World was created. The old bookmark retained the Campaign and archive selection. An invited player could enter Worlds but saw no NPC link. Both direct routes and the legacy link returned that player to the dashboard. Three original source checks initially inspected the old page modules. They now inspect the active Worlds pages with the original access and data checks.
- The four-account NPC lifecycle test used a fresh local PostgreSQL 18 cluster. The first run hit the fourth sign-in limit. The test now waits for the next sign-in window. A second run expected the old “Edit NPC” heading. The check now requires the actual name, NPC sheet label and Campaign-specific return link. The next run passed and exposed duplicate React keys on the unowned Creature panel. Separate keys and a repeat with a console assertion cleared that warning. Simple and Detailed creation, Race recovery, owner archive, administrator restore, unrelated G.O.D. and player denial, Creature snapshot preservation, old detail links, upgrade, cancellation, deletion audit and roster and Scene dependency protection all passed.
- The Admin cards passed keyboard activation and reduced-motion checks. A full-page narrow capture omitted text below the fold. Individual viewport captures of all four cards after scrolling verified their titles, descriptions and artwork. Screenshots remain in the ignored local review folder.
- The 458-file unit run passed 3,403 tests. Two temporary compiler checkouts lacked the compiler launcher and imported data files respectively. The repeat included both and passed all 3,316 inputs in the fresh source tree. Changed-file lint and 38 focused tests also passed. All three follow-ups are application or test changes with no new database operation.

### Hosted Atlas recheck

The original rollout at `12c4992d` passed all four push workflows. Follow-up `4a2ad131` passed normal CI, recovery, website and sprite checks. Ubuntu run 52824891354 attempts 1 and 3 timed out waiting for the saved Windward galaxy canvas on its first load. The single-job retry on attempt 2 could not download a build from that attempt. Use a full Ubuntu workflow retry when its build is needed. The publisher refused the unqualified source.

The first local diagnostic copy had an incorrect relative import. With that fixed, disposable development and optimized Chromium runs both opened the galaxy within the existing limit. The optimized trace showed repeated cancelled NPC page prefetch requests during Atlas use. The Worlds menu and entry now fetch NPCs only on navigation. A second optimized run passed the new zero-NPC-request check, placed three celestial objects, saved and reopened the map, and measured 16.8 ms p95 pan time. Production TypeScript checked all 3,645 files. The local runs do not establish the cause of the hosted timeout. The environment check now reports renderer state and pending resource types on failure without logging private content. The time limits, artwork, connection, performance and persistence checks remain in place.

For rollback use Git on main. Revert the visual commits from newest to oldest through `6cecf29c` inclusive, leaving `cdb972db` and the Tabletop release intact. Test and publish the reversion normally. There is no runtime switch or database downgrade. A server change remains a separate owner operation.
